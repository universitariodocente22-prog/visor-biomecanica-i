import { Color, Float32BufferAttribute, MeshStandardMaterial } from 'three';

const tissues = {
  bone: { color: 0xe0c7a6, roughness: .68, variation: .18, scale: 145 },
  cartilage: { color: 0x88a5a0, roughness: .48, variation: .12, scale: 100 },
  muscle: { color: 0xac5755, roughness: .55, variation: .24, scale: 164 },
  lung: { color: 0xbe7a80, roughness: .49, variation: .22, scale: 120 },
  disc: { color: 0x97aaa6, roughness: .56, variation: .16, scale: 108 },
};

function tissueFor({label = '', role}) {
  if (role === 'lung') return tissues.lung;
  if (role === 'disc' || /^Disco/.test(label)) return tissues.disc;
  if (role === 'cartilage' || /^(Cartílago|Tráquea)/.test(label)) return tissues.cartilage;
  if (role === 'muscle' || role === 'diaphragm' || /^(Bíceps|Tríceps|Deltoides|Flexores|Extensor|Músculos|Cuádriceps|Glúteo|Gastrocnemio|Tibial anterior)/.test(label)) return tissues.muscle;
  return tissues.bone;
}

function surfaceVariation(x, y, z, tissue) {
  const scale = tissue.scale;
  const broad = Math.sin(scale * (.34 * x + .59 * y - .73 * z)) *
    Math.sin(scale * (z + .31 * x - .19 * y));
  const fine = tissue === tissues.muscle
    ? Math.sin(scale * (2.1 * x + .23 * y + 1.65 * z) + 1.3 * Math.sin(y * 23))
    : Math.sin(scale * (2.9 * x - 1.6 * y)) * Math.sin(scale * (2.6 * z + .91 * y));
  return 1 + tissue.variation * (.68 * broad + .32 * fine);
}

// Cache the finish with the source asset. Animated meshes clone geometry only
// when they need to deform it; the atlas and its original normals stay intact.
export function finishAtlas(scene) {
  scene.traverse(mesh => {
    if (!mesh.isMesh || !mesh.userData.label) return;
    const tissue = tissueFor(mesh.userData);
    const softTissue = tissue === tissues.muscle || tissue === tissues.lung || mesh.userData.label === 'Tráquea';
    mesh.userData.tissue = softTissue ? 'soft' : 'support';
    const {position} = mesh.geometry.attributes;
    const colors = new Float32Array(position.count * 3);
    const base = new Color(tissue.color).convertSRGBToLinear();
    for (let i = 0; i < position.count; i++) {
      const shade = surfaceVariation(position.getX(i), position.getY(i), position.getZ(i), tissue);
      colors[i * 3] = base.r * shade;
      colors[i * 3 + 1] = base.g * shade;
      colors[i * 3 + 2] = base.b * shade;
    }
    mesh.geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    const {opacity, transparent, side} = mesh.material;
    mesh.material = new MeshStandardMaterial({
      vertexColors: true, roughness: tissue.roughness, metalness: 0,
      opacity, transparent, side, depthWrite: !transparent,
    });
  });
}
