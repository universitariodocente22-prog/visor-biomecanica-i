import {
  AnimationMixer, BoxGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Euler, Group, LoopOnce, MathUtils,
  Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3,
} from 'three';
import { barbellWeightLength, holdBarbell, placeBarbell } from './ajuste-postural.js?v=sentadilla-1';
import { gaitCycles } from './assets/ciclos-locomocion.js?v=detalle-1';

export const groundLevel = .008;
const point = new Vector3();

function forceMarker(parent, label, color, length, down = false, overlay = false) {
  const marker = new Group();
  marker.userData.label = label;
  const paint = new MeshBasicMaterial({color, depthTest: !overlay, depthWrite: !overlay,
    transparent: overlay, toneMapped: !overlay});
  const shaft = new Mesh(new CylinderGeometry(.006, .006, length - .035, 10), paint);
  const tip = new Mesh(new ConeGeometry(.018, .045, 14), paint);
  shaft.position.y = (length - .035) / 2;
  tip.position.y = length - .0225;
  shaft.userData = {ownedGeometry: true, ownedMaterial: true};
  tip.userData.ownedGeometry = true;
  if (overlay) {
    shaft.renderOrder = tip.renderOrder = 20;
    shaft.userData.overlayLabel = tip.userData.overlayLabel = true;
  }
  marker.add(shaft, tip);
  if (down) marker.rotation.x = Math.PI;
  parent.add(marker);
  return marker;
}

function bindJoint(mesh, name) {
  const bone = mesh.getObjectByName(name);
  const rest = bone.quaternion.clone();
  const basis = bone.getWorldQuaternion(new Quaternion());
  const inverse = basis.clone().invert();
  const rotation = new Quaternion();
  const euler = new Euler(0, 0, 0, 'YXZ');
  return (x, y = 0, z = 0) => {
    rotation.setFromEuler(euler.set(x, y, z));
    bone.quaternion.copy(rest).multiply(inverse).multiply(rotation).multiply(basis);
  };
}

function bindFoot(mesh, side) {
  const foot = mesh.getObjectByName('foot_' + side);
  const calf = mesh.getObjectByName('calf_' + side);
  const rest = calf.matrixWorld.clone().invert().multiply(foot.matrixWorld);
  const axis = new Vector3(1, 0, 0).applyQuaternion(
    foot.getWorldQuaternion(new Quaternion()).invert());
  const pose = new Matrix4();
  const bend = new Quaternion();
  return angle => {
    calf.updateWorldMatrix(true, false);
    foot.parent.updateWorldMatrix(true, false);
    pose.copy(foot.parent.matrixWorld).invert().multiply(calf.matrixWorld).multiply(rest);
    pose.decompose(foot.position, foot.quaternion, foot.scale);
    foot.quaternion.multiply(bend.setFromAxisAngle(axis, angle));
  };
}

function makeRig(mesh) {
  mesh.updateWorldMatrix(true, true);
  const pelvisBone = mesh.getObjectByName('pelvis');
  const pelvis = bindJoint(mesh, 'pelvis');
  const lowerSpine = bindJoint(mesh, 'spine_01');
  const upperSpine = bindJoint(mesh, 'spine_02');
  const head = bindJoint(mesh, 'head');
  const vertical = new Vector3(0, 1, 0).applyQuaternion(
    pelvisBone.parent.getWorldQuaternion(new Quaternion()).invert());
  const forward = new Vector3(0, 0, 1).applyQuaternion(
    pelvisBone.parent.getWorldQuaternion(new Quaternion()).invert());
  const height = pelvisBone.position.clone();
  const sides = ['r', 'l'].map(side => ({
    hip: bindJoint(mesh, 'thigh_' + side),
    knee: bindJoint(mesh, 'calf_' + side),
    ankle: bindFoot(mesh, side),
    shoulder: bindJoint(mesh, 'upperarm_' + side),
    elbow: bindJoint(mesh, 'lowerarm_' + side),
  }));

  return {
    raise(distance, shift) {
      pelvisBone.position.copy(height).addScaledVector(vertical, distance).addScaledVector(forward, shift);
    },
    pose(sample, running, correction = 0, squat = false, shift = 0, options = {}) {
      const [rise, tilt, roll, yaw, extension, bend, turn, ...limbs] = sample;
      this.raise(rise + correction, shift);
      pelvis(tilt, -yaw, roll);
      const lean = options.lean ?? (running ? .16 : .042);
      const neutral = running ? -.075 : -.34;
      lowerSpine(-.52 * (extension - neutral) + .55 * lean, -.55 * turn, .55 * bend);
      upperSpine(-.40 * (extension - neutral) + .45 * lean, -.45 * turn, .45 * bend);
      head(squat ? .75 * (extension - neutral) : 0);
      for (const [i, {hip, knee, ankle, shoulder, elbow}] of sides.entries()) {
        const direction = i === 0 ? 1 : -1;
        const [flex, adduct, rotate, flexKnee, dorsiflex, armFlex, flexElbow] = limbs.slice(i * 7, i * 7 + 7);
        hip(-flex, direction * rotate, direction * (.10 + adduct));
        knee(-flexKnee);
        ankle(-dorsiflex);
        const swing = direction * (squat ? -.27 : .50);
        shoulder(-armFlex, squat ? direction * .36 : 0, swing - (options.abduction && i === 0 ? options.abduction : 0));
        elbow(.62 - flexElbow);
      }
    },
  };
}

function coordinateGaitArms(mesh) {
  const thorax = mesh.getObjectByName('spine_03');
  const sides = ['r', 'l'].map(side => {
    const bone = name => mesh.getObjectByName(name + '_' + side);
    return {
      shoulder: bone('upperarm'), forearm: bone('lowerarm'), hand: bone('hand'),
      index: bone('index_01'), pinky: bone('pinky_01'),
      thigh: bone('thigh'), knee: bone('calf'),
    };
  });
  const lateral = new Vector3(1, 0, 0);
  const vertical = new Vector3(0, 1, 0);
  const modelOrientation = new Quaternion();
  const parentOrientation = new Quaternion();
  const localAxis = new Vector3();
  const rotation = new Quaternion();
  const first = new Vector3();
  const second = new Vector3();
  const axial = new Vector3();
  const radial = new Vector3();
  const neutral = new Vector3();
  const cross = new Vector3();

  function difference(from, to, result) {
    mesh.worldToLocal(from.getWorldPosition(first));
    mesh.worldToLocal(to.getWorldPosition(second));
    return result.subVectors(second, first);
  }

  function rotateInModel(bone, axis, angle) {
    bone.parent.getWorldQuaternion(parentOrientation).invert().multiply(modelOrientation);
    localAxis.copy(axis).applyQuaternion(parentOrientation);
    bone.quaternion.premultiply(rotation.setFromAxisAngle(localAxis, angle));
  }

  function transverseAngle(joint) {
    const line = difference(sides[0][joint], sides[1][joint], axial);
    return Math.atan2(line.z, line.x);
  }

  function sagittalAngle(from, to) {
    const segment = difference(from, to, axial);
    return Math.atan2(segment.z, -segment.y);
  }

  return mode => {
    mesh.updateWorldMatrix(true, true);
    if (mode === 'trote') {
      mesh.getWorldQuaternion(modelOrientation);
      const pelvisYaw = transverseAngle('thigh');
      const shoulderYaw = transverseAngle('shoulder');
      // The illustrative Jog clip turns both girdles together. Keep the legs
      // and give the upper body a modest counter-rotation for this clip.
      rotateInModel(thorax, vertical, shoulderYaw + .75 * pelvisYaw);
      for (const [i, arm] of sides.entries()) {
        const opposite = sides[1 - i];
        const thighFlex = sagittalAngle(opposite.thigh, opposite.knee);
        const targetSwing = -.14 + .47 * (thighFlex - .34);
        const swing = sagittalAngle(arm.shoulder, arm.forearm);
        rotateInModel(arm.shoulder, lateral, swing - targetSwing);
      }
    }
    for (const {forearm, hand, index, pinky} of sides) {
      // Twist around the forearm's long axis so the wrist and hand follow
      // together while the elbow keeps its flexion trajectory.
      difference(forearm, hand, axial).normalize();
      difference(pinky, index, radial);
      radial.addScaledVector(axial, -radial.dot(axial)).normalize();
      neutral.crossVectors(axial, lateral).normalize();
      const twist = Math.atan2(cross.crossVectors(radial, neutral).dot(axial), radial.dot(neutral));
      localAxis.copy(hand.position).normalize();
      forearm.quaternion.multiply(rotation.setFromAxisAngle(localAxis, twist));
    }
  };
}

function phaseSample(cycle, phase) {
  const index = phase * (cycle.samples.length - 1);
  const start = Math.floor(index);
  const a = cycle.samples[start];
  const b = cycle.samples[start + 1] ?? a;
  return a.map((value, i) => MathUtils.lerp(value, b[i], index - start));
}

function contactsAt(cycle, phase) {
  const t = phase % 1;
  return cycle.supports.map(intervals => intervals.some(([on, off]) => t >= on && t < off));
}

function supportWeights(cycle, phase) {
  const t = phase % 1;
  const margin = .048;
  return cycle.supports.map(intervals => {
    let weight = 0;
    for (const [on, off] of intervals) {
      for (const wrapped of [t - 1, t, t + 1]) {
        const loading = MathUtils.smoothstep(wrapped, on - margin, on + margin);
        const unloading = 1 - MathUtils.smoothstep(wrapped, off - margin, off + margin);
        weight += loading * unloading;
      }
    }
    return Math.min(1, weight);
  });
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

function stageFor(contacts, phase, cycle) {
  const [right, left] = contacts;
  if (right && left) return 'Doble apoyo';
  if (!right && !left) return 'Fase de vuelo';
  const index = right ? 0 : 1;
  const side = right ? 'derecho' : 'izquierdo';
  const other = right ? 'izquierdo' : 'derecho';
  const t = phase % 1;
  const interval = cycle?.supports[index].find(([on, off]) => t >= on && t < off);
  if (!interval) return 'Apoyo ' + side + ' · Balanceo ' + other;
  const [on, off] = interval;
  if (t - on < .045) return 'Contacto inicial ' + side;
  if (off - t < .055) return 'Despegue ' + side;
  return 'Apoyo ' + side + ' · Balanceo ' + other;
}

export function createHumanMotion(mesh, clips, animated, page) {
  const mixer = new AnimationMixer(mesh);
  const actions = new Map();
  for (const [mode, name] of [['trote', 'Jog'], ['reposo', 'Idle_Standing']]) {
    const clip = clips.find(candidate => candidate.name === name);
    if (!clip) continue;
    const action = mixer.clipAction(clip);
    action.setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    actions.set(mode, action);
  }

  const ground = new Group();
  ground.visible = animated;
  mesh.add(ground);
  if (page === 104) {
    const surface = new Mesh(new BoxGeometry(.42, .005, 1.18),
      new MeshBasicMaterial({color: 0x365467}));
    surface.position.set(0, groundLevel - .0025, .02);
    surface.userData = {label: 'Nivel de referencia del suelo', ownedGeometry: true, ownedMaterial: true};
    ground.add(surface);
  }
  const feet = ['r', 'l'].map((side, index) => {
    const pad = new Mesh(new CircleGeometry(.046, 24), new MeshBasicMaterial({
      color: index ? 0x62d5c8 : 0xf2ad6e, side: DoubleSide,
    }));
    pad.rotation.x = -Math.PI / 2;
    ground.add(pad);
    const ankle = mesh.getObjectByName('foot_' + side);
    const ball = mesh.getObjectByName('ball_' + side);
    const sole = ankle.worldToLocal(ankle.getWorldPosition(new Vector3()).add(new Vector3(0, -.065, -.036)));
    return {ankle, ball, sole, heel: new Vector3(), toe: new Vector3(), pad};
  });
  const rig = makeRig(mesh);
  const coordinateArms = animated ? coordinateGaitArms(mesh) : null;
  const weight = [9, 66].includes(page)
    ? forceMarker(mesh, 'Peso corporal', 0xeab078, .27, true, true) : null;
  const groundForces = weight ? ['derecho', 'izquierdo'].map(side => {
    const reaction = forceMarker(mesh, 'Componente vertical de la reacción del suelo · Pie ' + side,
      0x45f0c5, .23, false, true);
    reaction.scale.set(1.35, 1, 1.35);
    return reaction;
  }) : [];
  const forward = weight ? forceMarker(mesh, 'Dirección de avance', 0xa1beff, .25) : null;
  if (forward) forward.rotation.x = Math.PI / 2;
  const pelvis = mesh.getObjectByName('pelvis');
  let active;
  let weights = [1, 1];
  let floorClearance;
  const arms = ['r', 'l'].map(side =>
    ['upperarm', 'lowerarm', 'hand'].map(joint => mesh.getObjectByName(joint + '_' + side)));
  const reference = [0, 0, 0, 0, -.34, 0, 0, ...[0, 0, 0, 0, 0, 0, .62],
    ...[0, 0, 0, 0, 0, 0, .62]];
  let load;
  let squatFootZ;
  let stanceHeelZ;
  let closedToeZ;
  let recoveryStep;
  let seat;
  const controlled = ['abierta', 'cerrada', 'altura', 'base', 'tobillo', 'cadera', 'paso',
    'flexion', 'extension', 'lateral', 'rotacion', 'sagital', 'frontal', 'transversal'];

  function openChainSeat() {
    const furniture = new Group();
    furniture.userData.label = 'Banco · Estabiliza el muslo';
    const pad = new Mesh(new BoxGeometry(.43, .055, .36), new MeshStandardMaterial({color: 0x325a61, roughness: .79}));
    pad.position.set(0, .42, -.062);
    const metal = new MeshStandardMaterial({color: 0x707e85, metalness: .45, roughness: .41});
    furniture.add(pad);
    for (const x of [-.156, .156]) {
      for (const z of [-.184, .061]) {
        const leg = new Mesh(new BoxGeometry(.028, .402, .026), metal);
        leg.position.set(x, .201, z);
        furniture.add(leg);
      }
    }
    mesh.add(furniture);
    return furniture;
  }

  function buildRecoveryStep() {
    const settings = {lean: 0};
    rig.pose(reference, false, 0, false, 0, settings);
    const neutral = readFeet().map(p => p.clone());
    // Solve sampled sagittal poses once. Playback only interpolates the joint angles.
    const samples = [reference.slice()];
    const delta = .0005;
    const evaluate = sample => {
      sample[11] = sample[1] - sample[7] - sample[10];
      rig.pose(sample, false, 0, false, 0, settings);
      const [lead, stance] = readFeet();
      return lead.clone().sub(stance);
    };
    for (let i = 1; i <= 32; i++) {
      const progress = i / 32;
      const sample = reference.slice();
      sample[1] = .08 * progress;
      sample[4] -= .17 * progress;
      sample[14] = .22 * progress;
      sample[17] = -.66 * progress;
      sample[18] = sample[1] - sample[14] - sample[17];
      sample[19] = .43 * progress;
      sample[12] = -.25 * progress;
      const previous = samples.at(-1);
      sample[7] = previous[7] + .012;
      sample[10] = Math.min(-.05, previous[10]);
      const target = neutral[0].clone().sub(neutral[1]).add(new Vector3(
        0, .083 * Math.sin(Math.PI * progress), .285 * progress));
      for (let iteration = 0; iteration < 9; iteration++) {
        const at = evaluate(sample);
        const error = target.clone().sub(at);
        if (Math.hypot(error.y, error.z) < .0005) break;
        sample[7] += delta;
        const hip = evaluate(sample).sub(at).divideScalar(delta);
        sample[7] -= delta;
        sample[10] += delta;
        const knee = evaluate(sample).sub(at).divideScalar(delta);
        sample[10] -= delta;
        // Solve the two-dimensional foot error from the hip and knee derivatives.
        const determinant = hip.y * knee.z - hip.z * knee.y;
        if (Math.abs(determinant) < 1e-5) break;
        sample[7] += MathUtils.clamp((error.y * knee.z - error.z * knee.y) / determinant, -.2, .2);
        sample[10] = MathUtils.clamp(sample[10] +
          MathUtils.clamp((hip.y * error.z - hip.z * error.y) / determinant, -.2, .2), -1.55, 0);
      }
      evaluate(sample);
      samples.push(sample);
    }
    return {samples, stance: neutral[1], settings};
  }

  function recoveryPose(phase) {
    recoveryStep ??= buildRecoveryStep();
    const {samples, stance, settings} = recoveryStep;
    const progress = MathUtils.smoothstep(phase, .12, .50) * (1 - MathUtils.smoothstep(phase, .72, .96));
    const index = progress * (samples.length - 1);
    const low = Math.floor(index);
    const sample = samples[low].map((value, j) =>
      MathUtils.lerp(value, (samples[low + 1] ?? samples[low])[j], index - low));
    rig.pose(sample, false, 0, false, 0, settings);
    const [, support] = readFeet();
    rig.pose(sample, false, groundLevel - support.y, false, stance.z - support.z, settings);
    const [lead] = readFeet();
    const contact = lead.y <= groundLevel + .005;
    const stage = phase <= .12 ? 'Preparación · Apoyo bilateral'
      : phase < .50 ? 'Paso hacia delante · Descarga y avance del pie'
      : phase <= .72 ? 'Nuevo apoyo · Base de sustentación ampliada'
      : 'Retorno del ejemplo didáctico';
    return {contacts: [contact, true], stage};
  }

  function posturalPose(mode, phase) {
    if (mode === 'paso') return recoveryPose(phase);
    const amount = .5 - .5 * Math.cos(phase * 2 * Math.PI);
    const sample = reference.slice();
    const settings = {lean: 0};
    const setLegs = (hip, knee, ankle) => {
      for (const offset of [7, 14]) {
        sample[offset] = hip;
        sample[offset + 3] = knee;
        sample[offset + 4] = ankle;
      }
    };
    if (mode === 'abierta') {
      seat ??= openChainSeat();
      setLegs(1.40, -1.43, 0);
      sample[10] = -1.43 * (1 - amount);
      sample[0] = -.40;
      sample[11] = -.14 * amount;
      sample[12] = .34;
      sample[19] = .35;
    } else if (mode === 'cerrada' || mode === 'altura') {
      const depth = mode === 'altura' ? .70 : 1;
      if (mode === 'cerrada') sample[8] = sample[15] = .04 * amount;
      setLegs(.93 * amount * depth, -1.23 * amount * depth, .37 * amount * depth);
      sample[1] = .07 * amount;
      sample[4] -= .36 * amount;
      sample[12] = sample[19] = .68 * amount;
    } else if (mode === 'base') {
      sample[8] = sample[15] = -.24 * amount;
    } else if (mode === 'tobillo') {
      sample[1] = .11 * amount;
      sample[11] = sample[18] = .11 * amount;
    } else if (mode === 'cadera') {
      sample[4] -= .62 * amount;
      setLegs(.18 * amount, -.06 * amount, -.12 * amount);
    } else if (mode === 'flexion') sample[4] -= .83 * amount;
    else if (mode === 'extension') sample[4] += .42 * amount;
    else if (mode === 'lateral') sample[5] = -.43 * amount;
    else if (mode === 'rotacion' || mode === 'transversal') sample[6] = -.56 * amount;
    else if (mode === 'sagital') sample[12] = 1.57 * amount;
    else if (mode === 'frontal') settings.abduction = 1.28 * amount;

    if (seat) seat.visible = mode === 'abierta';
    const inPlace = mode === 'tobillo' || mode === 'cadera';
    const closed = mode === 'cerrada';
    if (closed && closedToeZ === undefined) {
      rig.pose(reference, false, 0, false, 0, settings);
      readFeet();
      closedToeZ = feet[1].toe.z;
    }
    if (inPlace && stanceHeelZ === undefined) {
      rig.pose(reference, false, 0, false, 0, settings);
      readFeet();
      stanceHeelZ = feet[1].heel.z;
    }
    rig.pose(sample, false, 0, false, 0, settings);
    const soles = readFeet();
    const accepted = mode === 'abierta' ? soles.slice(1) : soles;
    const height = groundLevel - Math.min(...accepted.map(foot => foot.y));
    const shift = inPlace ? stanceHeelZ - feet[1].heel.z : 0;
    rig.pose(sample, false, height, false, shift, settings);
    if (mode === 'abierta') {
      return {contacts: [false, true], stage: 'Extremo distal libre'};
    }
    if (closed) {
      const [right, left] = readFeet();
      const correction = groundLevel - Math.min(right.y, left.y);
      rig.pose(sample, false, height + correction, false, closedToeZ - feet[1].toe.z, settings);
      return {contacts: [true, true], stage: 'Apoyo de ambos pies'};
    }
    return {contacts: [true, true]};
  }

  function addLoad() {
    const barbell = new Group();
    barbell.userData.label = 'Carga externa';
    const steel = new MeshStandardMaterial({color: 0x85888c, metalness: .71, roughness: .32});
    const rubber = new MeshStandardMaterial({color: 0x272c2f, roughness: .75});
    const rod = new Mesh(new CylinderGeometry(.0125, .0125, 1.16, 18), steel);
    rod.rotation.z = Math.PI / 2;
    barbell.add(rod);
    for (const side of [-1, 1]) {
      for (const radius of [0, .048]) {
        const plate = new Mesh(new CylinderGeometry(.125 - radius * .30, .125 - radius * .30, .04, 38), rubber);
        plate.rotation.z = Math.PI / 2;
        plate.position.x = side * (.43 + radius);
        barbell.add(plate);
      }
    }
    const force = forceMarker(mesh, 'Peso de la barra', 0xe5a16e, barbellWeightLength, true, true);
    const reactions = ['derecho', 'izquierdo'].map(side =>
      forceMarker(mesh, 'Componente vertical de la reacción del suelo · Pie ' + side, 0x76c7b4, .14, false, true));
    mesh.add(barbell);
    return {barbell, force, reactions};
  }

  function readFeet() {
    mesh.updateWorldMatrix(true, true);
    return feet.map(({ankle, ball, sole, heel, toe}) => {
      mesh.worldToLocal(ankle.localToWorld(heel.copy(sole)));
      mesh.worldToLocal(ball.getWorldPosition(toe));
      return heel.y < toe.y ? heel : toe;
    });
  }

  const corrections = new Map();
  if (animated) {
    for (const [mode, cycle] of Object.entries(gaitCycles)) {
      const last = cycle.samples.length - 1;
      const offsets = cycle.samples.map((sample, i) => {
        rig.pose(sample, mode === 'carrera');
        const lowest = readFeet().filter((_, index) => contactsAt(cycle, i / last)[index])
          .reduce((height, foot) => Math.min(height, foot.y), Infinity);
        return Number.isFinite(lowest) ? groundLevel - lowest : null;
      });
      for (let i = 0; i < last; i++) {
        if (offsets[i] !== null) continue;
        let end = i + 1;
        while (offsets[end] === null) end++;
        const previous = offsets[i - 1];
        for (let j = i; j < end; j++) {
          offsets[j] = MathUtils.lerp(previous, offsets[end], (j - i + 1) / (end - i + 1));
        }
        i = end;
      }
      corrections.set(mode, offsets);
    }
  }

  const movement = (mode, phase) => {
    if (load) {
      load.barbell.visible = load.force.visible = mode === 'sentadilla';
      for (const reaction of load.reactions) reaction.visible = mode === 'sentadilla';
    }
    let postural;
    const cycle = gaitCycles[mode];
    if (controlled.includes(mode)) {
      active?.stop();
      active = null;
      postural = posturalPose(mode, phase);
    } else if (cycle) {
      active?.stop();
      active = null;
      const sample = phaseSample(cycle, phase);
      const offsets = corrections.get(mode);
      const index = phase * (offsets.length - 1);
      const lo = Math.floor(index);
      const correction = MathUtils.lerp(offsets[lo], offsets[lo + 1] ?? offsets[lo], index - lo);
      rig.pose(sample, mode === 'carrera', correction);
    } else if (mode === 'sentadilla') {
      active?.stop();
      active = null;
      load ??= addLoad();
      const depth = .5 - .5 * Math.cos(phase * 2 * Math.PI);
      const leg = [1.13 * depth, .052, 0, -1.47 * depth, .42 * depth, -.47, 1.17];
      const sample = [0, .08 * depth, 0, 0, -.34 - .49 * depth, 0, 0, ...leg, ...leg];
      rig.pose(sample, false, 0, true);
      const planted = readFeet();
      if (squatFootZ === undefined) {
        rig.pose([0, 0, 0, 0, -.34, 0, 0, ...leg.map((v, i) => [0, 2, 3, 4].includes(i) ? 0 : v),
          ...leg.map((v, i) => [0, 2, 3, 4].includes(i) ? 0 : v)], false, 0, true);
        squatFootZ = readFeet()[0].z;
        rig.pose(sample, false, 0, true);
        readFeet();
      }
      const height = groundLevel - Math.min(...planted.map(foot => foot.y));
      rig.pose(sample, false, height, true, squatFootZ - planted[0].z);
      mesh.updateWorldMatrix(true, true);
      const position = placeBarbell(mesh, load, arms.map(chain => chain[0]));
      holdBarbell(mesh, arms, position);
      for (const [i, foot] of readFeet().entries()) {
        load.reactions[i].position.set(foot.x, groundLevel + .003, foot.z);
      }
    } else {
      const action = actions.get(mode) ?? actions.get('reposo');
      if (!action) return;
      if (action !== active) {
        active?.stop();
        action.reset().play();
        active = action;
      }
      // The source trot clip repeats its stride twice.
      const time = mode === 'trote' ? phase / 2 : phase;
      action.time = time * action.getClip().duration;
      mixer.update(0);
    }
    if (!animated) return;
    if (cycle || mode === 'trote') coordinateArms(mode);
    const soles = readFeet();
    const contactHeight = .027;
    const contacts = postural?.contacts ?? (mode === 'sentadilla' ? [true, true]
      : cycle ? contactsAt(cycle, phase) : soles.map(sole => sole.y < contactHeight));
    weights = cycle ? supportWeights(cycle, phase) : mode === 'trote'
      ? soles.map(sole => 1 - MathUtils.smoothstep(sole.y, contactHeight - .003, contactHeight + .003))
      : contacts.map(Number);
    floorClearance = undefined;
    if (page === 104) {
      if (mode === 'marcha') floorClearance = 0;
      if (mode === 'carrera') floorClearance = runningClearance(phase);
      if (mode === 'trote') {
        // The source clip has no force-recorded events. Derive both the label
        // and the minimum clearance from the lowest sole reference.
        const lowest = Math.min(...soles.map(sole => sole.y));
        floorClearance = MathUtils.clamp(lowest - contactHeight, 0, .008);
      }
    }
    for (const [i, {pad}] of feet.entries()) {
      pad.visible = contacts[i];
      const {x, z} = soles[i];
      point.set(x, groundLevel + .003, z);
      pad.position.copy(point);
    }
    if (weight) {
      const hip = mesh.worldToLocal(pelvis.getWorldPosition(point));
      weight.position.copy(hip).add(new Vector3(0, .31, 0));
      forward.position.copy(hip).add(new Vector3(.155, .13, .18));
      for (const [i, marker] of groundForces.entries()) {
        marker.visible = contacts[i];
        marker.position.set(soles[i].x, groundLevel + .003, soles[i].z);
      }
    }
    if (mode === 'sentadilla') return phase < .5 ? 'Descenso con apoyo bilateral' : 'Ascenso con apoyo bilateral';
    return postural ? postural.stage : stageFor(contacts, phase, cycle);
  };
  movement.setSupports = positions => {
    for (const [i, {x, z}] of positions.entries()) {
      feet[i].pad.position.set(x, groundLevel + .003, z);
      groundForces[i]?.position.copy(feet[i].pad.position);
      load?.reactions[i].position.copy(feet[i].pad.position);
    }
  };
  movement.supportWeights = () => weights;
  movement.floorClearance = () => floorClearance;
  movement.load = () => load?.barbell.visible ? load : null;
  movement.reference = () => {
    active?.stop();
    active = null;
    rig.pose(reference, false);
  };
  return movement;
}
