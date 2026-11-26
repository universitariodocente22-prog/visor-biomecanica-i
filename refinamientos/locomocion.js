import {
  AnimationMixer, CircleGeometry, DoubleSide, Euler, Group, LoopOnce, MathUtils,
  Matrix4, Mesh, MeshBasicMaterial, Quaternion, Vector3,
} from 'three';
import { gaitCycles } from './assets/ciclos-locomocion.js?v=detalle-1';

const groundLevel = .008;
const point = new Vector3();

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
  const vertical = new Vector3(0, 1, 0).applyQuaternion(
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
    raise(distance) {
      pelvisBone.position.copy(height).addScaledVector(vertical, distance);
    },
    pose(sample, running, correction = 0) {
      const [rise, tilt, roll, yaw, extension, bend, turn, ...limbs] = sample;
      this.raise(rise + correction);
      pelvis(tilt, -yaw, roll);
      const lean = running ? .16 : .042;
      const neutral = running ? -.075 : -.34;
      lowerSpine(-.52 * (extension - neutral) + .55 * lean, -.55 * turn, .55 * bend);
      upperSpine(-.40 * (extension - neutral) + .45 * lean, -.45 * turn, .45 * bend);
      for (const [i, {hip, knee, ankle, shoulder, elbow}] of sides.entries()) {
        const direction = i === 0 ? 1 : -1;
        const [flex, adduct, rotate, flexKnee, dorsiflex, armFlex, flexElbow] = limbs.slice(i * 7, i * 7 + 7);
        hip(-flex, direction * rotate, direction * (.10 + adduct));
        knee(-flexKnee);
        ankle(-dorsiflex);
        shoulder(-armFlex, 0, direction * .50);
        elbow(.62 - flexElbow);
      }
    },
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

export function createHumanMotion(mesh, clips, animated) {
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
  let active;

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

  return (mode, phase) => {
    const cycle = gaitCycles[mode];
    if (cycle) {
      active?.stop();
      active = null;
      const sample = phaseSample(cycle, phase);
      const offsets = corrections.get(mode);
      const index = phase * (offsets.length - 1);
      const lo = Math.floor(index);
      const correction = MathUtils.lerp(offsets[lo], offsets[lo + 1] ?? offsets[lo], index - lo);
      rig.pose(sample, mode === 'carrera', correction);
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
    const soles = readFeet();
    const contacts = cycle ? contactsAt(cycle, phase) : soles.map(sole => sole.y < .027);
    for (const [i, {pad}] of feet.entries()) {
      pad.visible = contacts[i];
      const {x, z} = soles[i];
      point.set(x, groundLevel + .003, z);
      pad.position.copy(point);
    }
    return stageFor(contacts, phase, cycle);
  };
}
