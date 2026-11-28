"""Render the thorax reference from the existing atlas model.

Build the viewer with npm run build, then run from the repository root:

    blender --background --python-exit-code 1 --python tools/render_thorax_reference.py -- dist/assets/modelos/torax.glb referencia-torax.png
"""

import argparse
from pathlib import Path
import sys

import bpy
from mathutils import Vector


def render(model, output):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(model.resolve()))
    scene = bpy.context.scene
    meshes = [obj for obj in scene.objects if obj.type == "MESH"]
    if not meshes:
        raise ValueError("The source GLB contains no meshes")
    points = [obj.matrix_world @ Vector(corner) for obj in meshes for corner in obj.bound_box]
    minimum = Vector(tuple(min(point[i] for point in points) for i in range(3)))
    maximum = Vector(tuple(max(point[i] for point in points) for i in range(3)))
    center = (minimum + maximum) / 2
    size = max(maximum - minimum)

    def aim(obj):
        obj.rotation_euler = (center - obj.location).to_track_quat("-Z", "Y").to_euler()

    for mesh in meshes:
        for material in mesh.data.materials:
            if material is None or material.node_tree is None:
                continue
            shader = material.node_tree.nodes.get("Principled BSDF")
            if shader is None:
                continue
            cartilage = "cart" in material.name.lower()
            shader.inputs["Base Color"].default_value = (
                (0.30, 0.44, 0.39, 1) if cartilage else (0.70, 0.56, 0.39, 1)
            )
            shader.inputs["Roughness"].default_value = 0.58

    bpy.ops.object.camera_add(location=center + size * Vector((1.3, -3.0, 0.42)))
    camera = bpy.context.object
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = size * 1.24
    aim(camera)
    scene.camera = camera

    for direction, power in [((-0.8, -1, 1.6), 210), ((1, -0.5, 0.6), 80), ((0.3, 1.4, 1.1), 140)]:
        bpy.ops.object.light_add(type="AREA", location=center + size * Vector(direction))
        light = bpy.context.object
        light.data.energy = power * size ** 2
        light.data.size = size * 0.9
        aim(light)

    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = False
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 4
    scene.render.film_transparent = True
    scene.render.resolution_x = 640
    scene.render.resolution_y = 640
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.filepath = str(output.resolve())
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    if not args.model.is_file() or args.output.suffix.lower() != ".png":
        parser.error("Supply an existing GLB and an output path ending in .png")
    render(args.model, args.output)
