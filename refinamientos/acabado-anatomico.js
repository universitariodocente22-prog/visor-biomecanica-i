import { Color, Float32BufferAttribute, MeshStandardMaterial, Vector3 } from 'three';
import { addSurfaceCoordinates, addSurfaceRelief } from './microrrelieve.js?v=movimiento-2';

const tissues = {
  bone: {
    color: 0xd6be9a, roughness: .64, variation: .10, scale: 78,
    frequency: [720, 650, 720], height: .00024, grain: .40, roughnessDelta: .18,
  },
  cartilage: {
    color: 0x86a299, roughness: .38, variation: .08, scale: 92,
    frequency: [480, 460, 480], height: .00014, grain: .23, roughnessDelta: .18,
  },
  muscle: {
    color: 0x995049, roughness: .51, variation: .15, scale: 62,
    frequency: [400, 62, 400], height: .00027, grain: .55, roughnessDelta: .16, fiber: .74,
  },
  tendon: {
    color: 0xe2d1b7, roughness: .35, variation: .065, scale: 85,
    frequency: [490, 82, 490], height: .00015, grain: .23, roughnessDelta: .11, fiber: .48,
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
  if (role === 'tendon' || /^Tend[oó]n/.test(label)) return tissues.tendon;
  if (role === 'disc' || /^Disco/.test(label)) return tissues.disc;
  if (role === 'cartilage' || /^(Cartílago|Tráquea)/.test(label)) return tissues.cartilage;
  if (role === 'muscle' || role === 'diaphragm' || role === 'intercostal' || /^(Bíceps|Tríceps|Deltoides|Flexores|Extensor|Músculos|Cuádriceps|Glúteo|Gastrocnemio|Tibial anterior)/.test(label)) return tissues.muscle;
  return tissues.bone;
}

function longitudinalAxis(position) {
  // Approximate the predominant direction on elongated rest meshes.
  const step = Math.max(1, Math.ceil(position.count / 512));
  const center = new Vector3();
  const sample = new Vector3();
  let count = 0;
  for (let i = 0; i < position.count; i += step) {
    center.add(sample.fromBufferAttribute(position, i));
    count++;
  }
  center.divideScalar(count);
  let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
  for (let i = 0; i < position.count; i += step) {
    const {x, y, z} = sample.fromBufferAttribute(position, i).sub(center);
    xx += x * x; xy += x * y; xz += x * z;
    yy += y * y; yz += y * z; zz += z * z;
  }
  const axis = xx > yy && xx > zz ? new Vector3(1, 0, 0)
    : yy >= zz ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1);
  const weighted = a => sample.set(
    xx * a.x + xy * a.y + xz * a.z,
    xy * a.x + yy * a.y + yz * a.z,
    xz * a.x + yz * a.y + zz * a.z,
  );
  for (let i = 0; i < 7; i++) axis.copy(weighted(axis).normalize());
  return axis.dot(weighted(axis)) > .64 * (xx + yy + zz) ? axis : null;
}

function surfaceVariation(x, y, z, tissue) {
  const scale = tissue.scale;
  const broad = Math.sin(.55 * scale * (x + y + .71 * z)) *
    Math.sin(.38 * scale * (z + .41 * y - .31 * x));
  const fine = Math.sin(scale * (1.18 * x + .66 * y + .44 * z));
  return 1 + tissue.variation * (.75 * broad + .25 * fine);
}

function surfaceCurvature(geometry) {
  const {position, normal} = geometry.attributes;
  const index = geometry.index;
  if (!normal || !position.count) return null;
  const curvature = new Float32Array(position.count);
  const incidence = new Uint16Array(position.count);

  function edge(a, b) {
    const x = position.getX(b) - position.getX(a);
    const y = position.getY(b) - position.getY(a);
    const z = position.getZ(b) - position.getZ(a);
    const distance = Math.hypot(x, y, z);
    if (distance < 1e-7) return;
    curvature[a] += (normal.getX(a) * x + normal.getY(a) * y + normal.getZ(a) * z) / distance;
    curvature[b] -= (normal.getX(b) * x + normal.getY(b) * y + normal.getZ(b) * z) / distance;
    incidence[a]++;
    incidence[b]++;
  }

  const size = index?.count ?? position.count;
  const vertex = i => index ? index.getX(i) : i;
  for (let i = 0; i + 2 < size; i += 3) {
    const a = vertex(i);
    const b = vertex(i + 1);
    const c = vertex(i + 2);
    edge(a, b);
    edge(b, c);
    edge(c, a);
  }
  for (let i = 0; i < curvature.length; i++) curvature[i] /= incidence[i] || 1;
  return curvature;
}

// Cache the finish with the source asset. Animated meshes clone geometry only
// when they need to deform it; the atlas and its original normals stay intact.
export function finishAtlas(scene) {
  scene.traverse(mesh => {
    if (!mesh.isMesh || !mesh.userData.label) return;
    const tissue = tissueFor(mesh.userData);
    const softTissue = tissue === tissues.tendon || tissue === tissues.muscle || tissue === tissues.lung || mesh.userData.label === 'Tráquea';
    mesh.userData.tissue = softTissue ? 'soft' : 'support';
    const {position} = mesh.geometry.attributes;
    const fibrous = tissue === tissues.muscle || tissue === tissues.tendon;
    const axis = fibrous ? longitudinalAxis(position) : null;
    addSurfaceCoordinates(mesh.geometry, axis);
    const colors = new Float32Array(position.count * 3);
    const curvature = surfaceCurvature(mesh.geometry);
    const base = new Color(tissue.color).convertSRGBToLinear();
    for (let i = 0; i < position.count; i++) {
      // Restrained form contrast based on concavity of the actual mesh.
      const form = Math.max(.73, Math.min(1.04, 1 - 1.7 * (curvature?.[i] ?? 0)));
      const shade = form * surfaceVariation(position.getX(i), position.getY(i), position.getZ(i), tissue);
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
    const relief = fibrous && !axis ? {...tissue, frequency: [360, 360, 360], fiber: 0} : tissue;
    addSurfaceRelief(mesh.material, {...relief, roughness: tissue.roughnessDelta});
  });
}
