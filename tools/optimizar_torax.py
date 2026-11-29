"""Simplify each atlas part and measure deviations against its source surface."""
import argparse
import json
from pathlib import Path
import sys

import bpy
from mathutils.bvhtree import BVHTree


def vertices(mesh):
    return [v.co.copy() for v in mesh.vertices]


def surface(mesh, points):
    mesh.calc_loop_triangles()
    return BVHTree.FromPolygons(points, [t.vertices[:] for t in mesh.loop_triangles], all_triangles=True)


def max_distance(points, target):
    return max(target.find_nearest(point)[3] for point in points)


def optimize(source, output):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source.resolve()))
    scene = bpy.context.scene
    reports = []
    for obj in [o for o in scene.objects if o.type == 'MESH']:
        original = obj.data
        before = vertices(original)
        reference = surface(original, before)
        original_faces = len(original.loop_triangles)
        modifier = obj.modifiers.new('Simplificación', 'DECIMATE')
        for ratio in (.17, .25, .38, .55, .75, 1.0):
            modifier.ratio = ratio
            depsgraph = bpy.context.evaluated_depsgraph_get()
            candidate = bpy.data.meshes.new_from_object(obj.evaluated_get(depsgraph))
            after = vertices(candidate)
            reduced = surface(candidate, after)
            error = max(max_distance(before, reduced), max_distance(after, reference))
            if error <= .00075:
                break
            bpy.data.meshes.remove(candidate)
        else:
            raise RuntimeError(f'No admissible simplification: {obj.name}')
        obj.modifiers.remove(modifier)
        obj.data = candidate
        bpy.data.meshes.remove(original)
        reports.append({
            'label': obj.name, 'source_triangles': original_faces,
            'optimized_triangles': len(candidate.loop_triangles),
            'max_vertex_to_surface_mm': error * 1000,
        })
    bpy.ops.export_scene.gltf(filepath=str(output.resolve()), export_format='GLB', export_extras=True)
    output.with_suffix('.json').write_text(json.dumps(reports, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'parts': len(reports),'triangles': sum(p['optimized_triangles'] for p in reports),
        'maximum_sampled_error_mm': max(p['max_vertex_to_surface_mm'] for p in reports),
        'bytes': output.stat().st_size}, ensure_ascii=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('reference', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    optimize(args.reference, args.output)
