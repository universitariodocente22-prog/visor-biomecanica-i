import {
  Bone, Float32BufferAttribute, Group, MathUtils, Matrix4, Quaternion, Skeleton, SkinnedMesh, Sphere,
  Uint16BufferAttribute, Vector3,
} from 'three';
import { holdBarbell, placeBarbell, reachTwoJointChain } from './ajuste-postural.js?v=apoyo-1';
import { gaitCycles } from './assets/ciclos-locomocion.js?v=detalle-1';

const current = new Quaternion();
const desired = new Vector3();
const inverse = new Quaternion();
const modelBasis = new Quaternion();

const trunk = [
  ['pelvis', 'pelvis', null, [0, .825, .065]],
  ['lumbar', 'spine_01', 'pelvis', [0, .94, .046]],
  ['torax', 'spine_03', 'lumbar', [0, 1.19, .056]],
  ['cabeza', 'head', 'torax', [0, 1.440, .062]],
];

function limbJoints(side) {
  const s = side === 'r' ? -1 : 1;
  return [
    ['brazo', 'upperarm', 'torax', [.162 * s, 1.316, .076]],
    ['antebrazo', 'lowerarm', 'brazo', [.219 * s, 1.041, .077]],
    ['mano', 'hand', 'antebrazo', [.257 * s, .799, .123]],
    ['muslo', 'thigh', 'pelvis', [.067 * s, .816, .079]],
    ['pierna', 'calf', 'muslo', [.085 * s, .373, .079]],
    ['pie', 'foot', 'pierna', [.084 * s, .004, .078]],
  ].map(([name, source, parent, point]) => [
    name + side, source + '_' + side, ['torax', 'pelvis'].includes(parent) ? parent : parent + side, point,
  ]);
}

function boneFor(label, model) {
  if (/^Cráneo/.test(label)) return 'cabeza';
  if (/^Pelvis/.test(label)) return 'pelvis';
  if (/^(Columna|Caja)/.test(label)) return 'torax';
  if (model === 'tronco') return /Oblicuo/.test(label) ? 'lumbar' : 'torax';
  if (model.startsWith('mmss')) {
    if (/^(Clavícula|Escápula|Supraespinoso|Infraespinoso|Redondo menor|Subescapular)/.test(label)) return 'torax';
    if (/^(Carpo|Metacarpo|Falanges|Músculos intrínsecos)/.test(label)) return 'mano';
    if (/^(Húmero|Deltoides|Bíceps|Tríceps|Braquial )/.test(label)) return 'brazo';
    return 'antebrazo';
  }
  if (/^Hueso coxal/.test(label)) return 'pelvis';
  if (/^(Tarso|Músculos plantares)/.test(label)) return 'pie';
  if (/^(Tibia|Fíbula|Gastrocnemio|Tibial|Sóleo|Fibular)/.test(label)) return 'pierna';
  return 'muslo';
}

function influencedBy(label, main, y, side) {
  const limb = main.slice(0, -1);
  if (/^Columna/.test(label)) return ['lumbar', 'torax', MathUtils.smoothstep(y, .99, 1.31)];
  if (/^(Glúteo)/.test(label)) return [main, 'pelvis', MathUtils.smoothstep(y, .724, .857)];
  if (/^(Pectoral|Serrato)/.test(label)) return [main, 'brazo' + side, 0];
  if (/^(Braquiorradial|Bíceps braquial|Braquial |Tríceps)/.test(label)) {
    const t = 1 - MathUtils.smoothstep(y, 1.011, 1.122);
    return ['brazo' + side, 'antebrazo' + side, t];
  }
  if (/^(Bíceps femoral|Semitendinoso|Semimembranoso)/.test(label)) {
    return [main, 'pierna' + side, 1 - MathUtils.smoothstep(y, .330, .480)];
  }
  if (/^Músculos plantares/.test(label)) {
    // The labeled atlas mesh includes extrinsic tendons running from the leg
    // into the sole. The intrinsic plantar vertices stay bound to the foot.
    return ['pierna' + side, 'pie' + side, 1 - MathUtils.smoothstep(y, .016, .125)];
  }
  if (/^(Gastrocnemio|Sóleo|Tibial anterior|Fibular largo)/.test(label)) {
    return [main, 'pie' + side, 1 - MathUtils.smoothstep(y, .016, .125)];
  }
  if (limb === 'antebrazo' && /^(Flexores|Extensor)/.test(label)) {
    return [main, 'mano' + side, 1 - MathUtils.smoothstep(y, .765, .826)];
  }
  return [main, main, 0];
}

export function mirrorGeometry(geometry) {
  const result = geometry.clone();
  const names = ['position', 'normal', 'surfacePoint'];
  for (const name of names) {
    const attribute = result.getAttribute(name);
    if (!attribute) continue;
    for (let i = 0; i < attribute.count; i++) attribute.setX(i, -attribute.getX(i));
  }
  if (result.index) {
    for (let i = 0; i < result.index.count; i += 3) {
      const a = result.index.getX(i + 1);
      result.index.setX(i + 1, result.index.getX(i + 2));
      result.index.setX(i + 2, a);
    }
  }
  result.boundingBox = null;
  result.boundingSphere = null;
  return result;
}

function runningClearance(phase) {
  const [[first], [second]] = gaitCycles.carrera.supports;
  // Each stride has one stance interval per side. Fade clearance in and out at the measured events.
  const t = phase % 1;
  const [takeoff, landing] = t < second[0] ? [first[1], second[0]] : [second[1], 1 + first[0]];
  if (t <= takeoff || t >= landing) return 0;
  const progress = (t - takeoff) / (landing - takeoff);
  return .008 * Math.sin(Math.PI * progress) ** 2;
}

export function createBodyAtlas(avatar, sources, ground) {
  const atlas = new Group();
  atlas.name = 'Cuerpo anatómico';
  const avatarMeshes = [];
  avatar.traverse(node => { if (node.isSkinnedMesh) avatarMeshes.push(node); });
  const bindHost = new Group();
  avatar.updateWorldMatrix(true, true);
  avatar.getWorldQuaternion(modelBasis).invert();

  const joints = new Map();
  const all = [...trunk, ...limbJoints('r'), ...limbJoints('l')];
  for (const [key, source, parent, coordinates] of all) {
    const bone = new Bone();
    const point = new Vector3(...coordinates);
    bone.position.copy(point);
    const relative = joints.get(parent);
    if (relative) bone.position.sub(relative.point);
    (relative?.bone ?? bindHost).add(bone);
    const driver = avatar.getObjectByName(source);
    joints.set(key, {
      bone, driver, point, parent: relative, index: joints.size,
      restInverse: driver.getWorldQuaternion(new Quaternion()).premultiply(modelBasis).invert(), delta: new Quaternion(),
    });
  }
  atlas.add(bindHost);
  atlas.updateMatrixWorld(true);
  const skeleton = new Skeleton([...joints.values()].map(({bone}) => bone));
  const feet = ['r', 'l'].map(side => ({
    bone: joints.get('pie' + side).bone,
    calf: joints.get('pierna' + side).bone,
    thigh: joints.get('muslo' + side).bone,
    surface: [],
    heel: new Vector3(0, -.069, -.039),
    toe: new Vector3(0, -.069, .132),
    point: new Vector3(),
  }));
  const arms = ['r', 'l'].map(side =>
    ['brazo', 'antebrazo', 'mano'].map(joint => joints.get(joint + side).bone));
  const pelvis = joints.get('pelvis').driver;
  const restPelvis = pelvis.getWorldPosition(new Vector3());
  const root = new Vector3();

  for (const {name, scene} of sources) {
    scene.traverse(mesh => {
      const label = mesh.userData.label;
      if (!mesh.isMesh || !label) return;
      if (name === 'esqueleto' && !/^(Caja|Columna|Cráneo|Pelvis)/.test(label)) return;
      if (name === 'mmii' && /^Hueso coxal/.test(label)) return;
      const part = boneFor(label, name);
      for (const side of ['r', 'l']) {
        const paired = name !== 'esqueleto';
        if (!paired && side === 'l') continue;
        const main = ['pelvis', 'lumbar', 'torax', 'cabeza'].includes(part) ? part : part + side;
        const geometry = side === 'l' ? mirrorGeometry(mesh.geometry) : mesh.geometry.clone();
        const {position} = geometry.attributes;
        if (ground !== undefined && /^Tarso/.test(label)) {
          const foot = feet[side === 'r' ? 0 : 1];
          const pivot = joints.get(main).point;
          for (let i = 0; i < position.count; i++) {
            foot.surface.push(new Vector3().fromBufferAttribute(position, i).sub(pivot));
          }
        }
        const indexes = new Uint16Array(position.count * 4);
        const weights = new Float32Array(position.count * 4);
        for (let i = 0; i < position.count; i++) {
          const [first, second, mix] = influencedBy(label, main, position.getY(i), side);
          indexes[i * 4] = joints.get(first).index;
          indexes[i * 4 + 1] = joints.get(second).index;
          weights[i * 4] = 1 - mix;
          weights[i * 4 + 1] = mix;
        }
        geometry.setAttribute('skinIndex', new Uint16BufferAttribute(indexes, 4));
        geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
        // r147 uses the rest geometry bounds to reject rays before its skinning test.
        geometry.boundingBox = null;
        geometry.boundingSphere = new Sphere(new Vector3(0, .80, .06), 1.16);
        const highlighted = /^(Glúteo mayor|Cuádriceps)/.test(label);
        const material = highlighted ? mesh.material.clone() : mesh.material;
        if (highlighted) {
          material.onBeforeCompile = mesh.material.onBeforeCompile;
          material.customProgramCacheKey = mesh.material.customProgramCacheKey;
        }
        const model = new SkinnedMesh(geometry, material);
        model.name = label;
        const other = label.replace(/derech[oa]/, word => word.endsWith('a') ? 'izquierda' : 'izquierdo');
        model.userData = {...mesh.userData, ownedGeometry: true, ownedMaterial: highlighted, label: side === 'l' ? other : label};
        model.frustumCulled = false;
        atlas.add(model);
        model.bind(skeleton, atlas.matrixWorld);
      }
    });
  }

  avatar.add(atlas);
  atlas.position.set(0, .069, -.060);
  atlas.visible = false;
  let layer = 'human';
  const pelvisBone = joints.get('pelvis').bone;
  const neutralFloor = -.069;
  const localFloor = ground - atlas.position.y;
  const solePoint = new Vector3();
  const footprint = new Matrix4();
  const atlasInverse = new Matrix4();
  const ankleOrientation = new Quaternion();
  const soleContact = foot => {
    // The foot skeleton mesh is rigidly bound to the ankle. Its lowest point
    // can move from the calcaneus to the forefoot as the ankle rotates.
    footprint.multiplyMatrices(atlasInverse.copy(atlas.matrixWorld).invert(), foot.bone.matrixWorld);
    foot.point.y = Infinity;
    for (const vertex of foot.surface) {
      solePoint.copy(vertex).applyMatrix4(footprint);
      if (solePoint.y < foot.point.y) foot.point.copy(solePoint);
    }
    return foot.point;
  };
  const fitFootContact = (support, clearance) => {
    const height = localFloor + clearance;
    const weights = support.map(value => Math.min(1, value * 2));
    const floorOffsets = feet.map((foot, i) =>
      Math.min(0, height - soleContact(foot).y) * weights[i]);
    // Bring the hips closer to a lower target before extending the legs.
    // This leaves room for the solver to reach without separating the joints.
    pelvisBone.position.y += Math.min(...floorOffsets);
    atlas.updateWorldMatrix(true, true);
    for (const [i, foot] of feet.entries()) {
      const {bone, calf, thigh} = foot;
      const rise = height - soleContact(foot).y;
      const adjustment = rise > 0 ? rise : rise * weights[i];
      if (Math.abs(adjustment) < .0002 && clearance === 0) continue;
      const target = atlas.worldToLocal(bone.getWorldPosition(new Vector3()));
      target.y += adjustment;
      bone.getWorldQuaternion(ankleOrientation);
      const knee = atlas.worldToLocal(calf.getWorldPosition(new Vector3()));
      // Keep the knee on the anterior side of the chain near full extension.
      knee.z += .055;
      reachTwoJointChain(thigh, calf, bone, atlas.localToWorld(target), atlas.localToWorld(knee));
      bone.quaternion.copy(calf.getWorldQuaternion(inverse).invert().multiply(ankleOrientation));
      bone.updateWorldMatrix(false, true);
    }
  };
  return {
    dispose: () => skeleton.dispose(),
    show(next) {
      layer = next;
      atlas.visible = next !== 'human';
      for (const leaf of avatarMeshes) leaf.visible = !atlas.visible;
      for (const leaf of atlas.children) {
        if (!leaf.isMesh) continue;
        leaf.visible = next === 'all' || next === 'extensors' || next === leaf.userData.tissue;
        if (leaf.userData.ownedMaterial) {
          leaf.material.emissive.setHex(next === 'extensors' ? 0x137771 : 0x000000);
          leaf.material.emissiveIntensity = .92;
        }
      }
    },
    update(support = [1, 1], load, updateSupport, mode, phase) {
      if (layer === 'human') return;
      avatar.updateWorldMatrix(true, true);
      avatar.worldToLocal(pelvis.getWorldPosition(root));
      root.sub(restPelvis);
      pelvisBone.position.copy(joints.get('pelvis').point).add(root);
      avatar.getWorldQuaternion(modelBasis).invert();
      for (const {bone, driver, parent, restInverse, delta} of joints.values()) {
        delta.copy(driver.getWorldQuaternion(current)).premultiply(modelBasis).multiply(restInverse);
        if (parent) bone.quaternion.copy(inverse.copy(parent.delta).invert()).multiply(delta);
        else bone.quaternion.copy(delta);
      }
      atlas.updateWorldMatrix(true, true);
      // Ramp the floor correction across contact changes. Rigidly swapping feet
      // on the measured event can produce a visible pelvis jump on this atlas.
      let total = 1 - Math.max(...support);
      let sum = 0;
      for (const [i, {bone, heel, toe}] of feet.entries()) {
        if (!support[i]) continue;
        const lower = Math.min(...[heel, toe].map(point =>
          atlas.worldToLocal(bone.localToWorld(desired.copy(point))).y));
        const correction = neutralFloor - lower;
        const weight = support[i] * Math.exp(18 * correction);
        total += weight;
        sum += weight * correction;
      }
      if (total > 0) pelvisBone.position.y += sum / total;
      atlas.updateWorldMatrix(true, true);
      const fitFeet = ['marcha', 'carrera'].includes(mode) && feet.every(foot => foot.surface.length);
      if (fitFeet) fitFootContact(support, mode === 'carrera' ? runningClearance(phase) : 0);
      if (load) {
        const position = placeBarbell(avatar, load, arms.map(chain => chain[0]));
        holdBarbell(avatar, arms, position);
      }
      for (const foot of feet) {
        const {bone, toe, heel, point} = foot;
        if (fitFeet) {
          avatar.worldToLocal(atlas.localToWorld(soleContact(foot)));
        } else {
          const back = avatar.worldToLocal(bone.localToWorld(desired.copy(heel)));
          avatar.worldToLocal(bone.localToWorld(point.copy(toe)));
          if (back.y < point.y) point.copy(back);
        }
      }
      updateSupport?.(feet.map(foot => foot.point));
      skeleton.update();
    },
  };
}
