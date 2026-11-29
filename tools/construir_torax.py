"""Export a labelled thoracic reference from the DBCLS BodyParts3D IS-A data."""
import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path
import sys
from zipfile import ZipFile

import bpy
from mathutils import Vector

ORDINALS = (
    'first', 'second', 'third', 'fourth', 'fifth', 'sixth',
    'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth',
)
SOURCE = 'BodyParts3D, © The Database Center for Life Science, CC BY 4.0'


def build(directory, destination):
    with (directory / 'isa-elementos.tsv').open(encoding='utf-8-sig') as stream:
        by_name = defaultdict(list)
        for row in csv.DictReader(stream, delimiter='\t'):
            by_name[row['name']].append((row['concept id'], row['element file id']))
    specs = [
        ('manubrium', 'Manubrio del esternón', 'sternum', 0, 0),
        ('body of sternum', 'Cuerpo del esternón', 'sternum', 0, 0),
        ('xiphoid process', 'Apófisis xifoides', 'sternum', 0, 0),
    ]
    for level, ordinal in enumerate(ORDINALS, 1):
        specs.append((f'{ordinal} thoracic vertebra', f'Vértebra T{level}', 'vertebra', level, 0))
        for en, es, side in [('right', 'derecha', -1), ('left', 'izquierda', 1)]:
            specs.append((f'{en} {ordinal} rib', f'Costilla {level} {es}', 'rib', level, side))
            if level <= 7:
                specs.append((f'{en} {ordinal} costal cartilage',
                    f'Cartílago costal {level} {es}', 'cartilage', level, side))

    bpy.ops.wm.read_factory_settings(use_empty=True)
    items = []
    with ZipFile(directory / 'atlas-isa.zip') as archive:
        members = {Path(name).stem: name for name in archive.namelist() if name.lower().endswith('.obj')}
        for spec in specs:
            term, label, role, level, side = spec
            records = by_name[term]
            if not records:
                raise ValueError(f'Structure missing from atlas: {term}')
            vertices, faces = [], []
            for _, key in records:
                start = len(vertices)
                with archive.open(members[key]) as stream:
                    for line in stream:
                        row = line.split()
                        if row and row[0] == b'v':
                            vertices.append(Vector(tuple(float(x) for x in row[1:4])))
                        if row and row[0] == b'f':
                            faces.append(tuple(start + int(x.split(b'/')[0]) - 1 for x in row[1:]))
            if not vertices or not faces:
                raise ValueError(f'Empty structure: {term}')
            items.append((spec, records, vertices, faces))

    def center(item):
        verts = item[2]
        return Vector(tuple((min(p[i] for p in verts) + max(p[i] for p in verts)) / 2 for i in range(3)))

    named = {part[0][0]: part for part in items}
    right = center(named['right first rib'])
    left = center(named['left first rib'])
    front = center(named['body of sternum'])
    back = center(named['sixth thoracic vertebra'])
    upper = center(named['first thoracic vertebra'])
    lower = center(named['twelfth thoracic vertebra'])
    signs = (1 if left.x > right.x else -1, -1 if front.y > back.y else 1, 1 if upper.z > lower.z else -1)
    origin = (upper + lower) / 2
    origin.y = (front.y + back.y) / 2
    flip = signs[0] * signs[1] * signs[2] < 0
    root = bpy.data.objects.new('Caja torácica', None)
    bpy.context.collection.objects.link(root)
    root['source'] = SOURCE
    root['atlas_version'] = 'IS-A 4.0'
    root['unsegmented_costal_cartilage_levels'] = '8, 9, 10'
    bone = create_material('Hueso', (.72, .60, .46), .58)
    cartilage = create_material('Cartílago costal', (.24, .48, .46), .47)
    counts = defaultdict(int)
    triangles = 0
    for spec, records, vertices, faces in items:
        _, label, role, level, side = spec
        mesh = bpy.data.meshes.new(label)
        points = [tuple((p[i] - origin[i]) * signs[i] * .001 for i in range(3)) for p in vertices]
        mesh.from_pydata(points, [], [face[::-1] for face in faces] if flip else faces)
        mesh.update()
        for polygon in mesh.polygons:
            polygon.use_smooth = True
        obj = bpy.data.objects.new(label, mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent = root
        obj.data.materials.append(cartilage if role == 'cartilage' else bone)
        obj['label'] = label
        obj['role'] = role
        obj['level'] = level
        obj['side'] = side
        obj['fma'] = records[0][0]
        obj['atlas_elements'] = ' '.join(x[1] for x in records)
        if role == 'rib':
            obj['anterior_attachment'] = 'sternum' if level <= 7 else 'costal_arch' if level <= 10 else 'free'
        counts[role] += 1
        triangles += sum(len(face) - 2 for face in faces)

    assert dict(counts) == {'sternum': 3, 'vertebra': 12, 'rib': 24, 'cartilage': 14}
    bpy.ops.export_scene.gltf(filepath=str(destination), export_format='GLB', export_extras=True)
    print(json.dumps({'parts': dict(counts), 'triangles': triangles,
        'bytes': destination.stat().st_size, 'axis_signs': signs}, ensure_ascii=False))


def create_material(name, color, roughness):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = roughness
    return material


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('references', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    build(args.references, args.output.resolve())
