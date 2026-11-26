import { Color, Float32BufferAttribute, MeshStandardMaterial } from 'three';
import { addSurfaceCoordinates, addSurfaceRelief } from './microrrelieve.js?v=estudio-1';

const tissues = {
  bone: {
    color: 0xc9ad88, roughness: .62, variation: .16, scale: 105,
    frequency: [830, 720, 830], height: .00034, grain: .56, roughnessDelta: .23,
  },
  cartilage: {
    color: 0x8b9d94, roughness: .43, variation: .10, scale: 115,
    frequency: [480, 460, 480], height: .00014, grain: .23, roughnessDelta: .18,
  },
  muscle: {
    color: 0xa4534b, roughness: .49, variation: .28, scale: 115,
    frequency: [960, 105, 960], height: .00026, grain: .48, roughnessDelta: .21, fiber: .64,
  },
  lung: {
    color: 0xb77579, roughness: .46, variation: .16, scale: 160,
    frequency: [510, 630, 510], height: .00028, grain: .38, roughnessDelta: .20,
  },
  disc: {
    color: 0x9c9e85, roughness: .55, variation: .12, scale: 108,
    frequency: [440, 700, 440], height: .00015, grain: .34, roughnessDelta: .18,
  },
};

const humanProfiles = {
  skin: {frequency: [1100, 940, 1100], height: .000105, grain: .22, roughness: .13},
  fabric: {frequency: [1600, 1330, 1600], height: .00010, grain: .25, roughness: .16, fiber: .29},
  leather: {frequency: [980, 920, 980], height: .00014, grain: .22, roughness: .19},
};

export function finishHuman(scene, skin) {
  const enhanced = new Set();
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      const profile = material.name.endsWith('.body') ? humanProfiles.skin
        : /top|bottom/.test(material.name) ? humanProfiles.fabric
        : /shoes/.test(material.name) ? humanProfiles.leather : null;
      if (!profile) continue;
      addSurfaceCoordinates(mesh.geometry);
      if (enhanced.has(material)) continue;
      enhanced.add(material);
      material.envMapIntensity = profile === humanProfiles.skin ? .66 : .84;
      if (skin && profile === humanProfiles.skin) material.map = skin;
      addSurfaceRelief(material, profile);
    }
  });
}

function tissueFor({label = '', role}) {
  if (role === 'lung') return tissues.lung;
  if (role === 'tendon') return tissues.disc;
  if (role === 'disc' || /^Disco/.test(label)) return tissues.disc;
  if (role === 'cartilage' || /^(Cartílago|Tráquea)/.test(label)) return tissues.cartilage;
  if (role === 'muscle' || role === 'diaphragm' || role === 'intercostal' || /^(Bíceps|Tríceps|Deltoides|Flexores|Extensor|Músculos|Cuádriceps|Glúteo|Gastrocnemio|Tibial anterior)/.test(label)) return tissues.muscle;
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
    const softTissue = mesh.userData.role === 'tendon' || tissue === tissues.muscle || tissue === tissues.lung || mesh.userData.label === 'Tráquea';
    mesh.userData.tissue = softTissue ? 'soft' : 'support';
    addSurfaceCoordinates(mesh.geometry);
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
    const intercostals = mesh.userData.role === 'intercostal';
    const {side} = mesh.material;
    const opacity = intercostals ? .78 : mesh.material.opacity;
    const transparent = intercostals || mesh.material.transparent;
    mesh.material = new MeshStandardMaterial({
      vertexColors: true, roughness: tissue.roughness, metalness: 0,
      opacity, transparent, side, depthWrite: !transparent, envMapIntensity: .81,
    });
    addSurfaceRelief(mesh.material, {...tissue, roughness: tissue.roughnessDelta});
  });
}
