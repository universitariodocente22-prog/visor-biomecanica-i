"""Produce a review GLB for one atlas structure using TRELLIS.2 on CUDA."""

import argparse
import os
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mesh", type=Path, help="One isolated atlas structure in GLB, OBJ or PLY")
    parser.add_argument("reference", type=Path, help="Image of the same structure without labels")
    parser.add_argument("output", type=Path, help="New .glb path outside the deployed asset directory")
    args = parser.parse_args()
    if args.output.suffix.lower() != ".glb" or args.output.exists():
        parser.error("Use a new .glb path for the candidate")
    if not args.mesh.is_file() or not args.reference.is_file():
        parser.error("Both the mesh and the reference image must exist")

    os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF", "expandable_segments:True")
    import torch

    if not torch.cuda.is_available():
        parser.error("TRELLIS.2 requires a CUDA-enabled NVIDIA GPU")

    import trimesh
    from PIL import Image
    from scipy.spatial import cKDTree
    from trellis2.pipelines import Trellis2TexturingPipeline

    scene = trimesh.load_scene(args.mesh, process=False)
    if len(scene.graph.nodes_geometry) != 1:
        parser.error("Export one atlas structure at a time to preserve the source labels")
    mesh, = scene.dump()
    if not isinstance(mesh, trimesh.Trimesh) or len(mesh.faces) == 0:
        parser.error("The input must contain a triangle mesh")
    center = mesh.bounds.mean(axis=0)
    extent = float(max(mesh.extents))
    if extent <= 0:
        parser.error("The input mesh has no spatial extent")

    pipeline = Trellis2TexturingPipeline.from_pretrained(
        "microsoft/TRELLIS.2-4B", config_file="texturing_pipeline.json"
    )
    pipeline.cuda()
    with Image.open(args.reference) as image:
        finished = pipeline.run(mesh, image.convert("RGBA"), seed=42, resolution=512, texture_size=1024)

    # Restore the atlas coordinate frame after the pipeline's normalization.
    finished.apply_scale(extent / 0.99999)
    finished.apply_translation(center)
    tolerance = extent * 1e-5
    before = cKDTree(mesh.vertices)
    after = cKDTree(finished.vertices)
    if (
        len(mesh.faces) != len(finished.faces)
        or max(before.query(finished.vertices)[0]) > tolerance
        or max(after.query(mesh.vertices)[0]) > tolerance
    ):
        raise RuntimeError("Candidate geometry failed comparison with the atlas mesh")

    finished.visual.material.metallicFactor = 0.0
    args.output.parent.mkdir(parents=True, exist_ok=True)
    finished.export(args.output)


if __name__ == "__main__":
    main()
