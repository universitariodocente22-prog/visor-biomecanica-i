import * as T from 'three';

const yAxis = new T.Vector3(0, 1, 0);
const vec = (x, y, z) => new T.Vector3(x, y, z);
const range = (value, lower, upper) => Math.max(lower, Math.min(upper, value));
const rise = phase => .5 - .5 * Math.cos(2 * Math.PI * phase);
const sizeOf = object => new T.Box3().setFromObject(object, true);
const centerOf = object => sizeOf(object).getCenter(new T.Vector3());

function joint(parent, point, children) {
  const group = new T.Group();
  group.position.copy(parent.worldToLocal(point.clone()));
  parent.add(group);
  for (const child of children.filter(Boolean)) group.attach(child);
  return group;
}

function pivotOf(object, endpoint, inset = .04) {
  const box = sizeOf(object);
  const p = box.getCenter(new T.Vector3());
  const span = box.max.y - box.min.y;
  p.y = endpoint === 'top' ? box.max.y - span * inset : box.min.y + span * inset;
  return p;
}

function hinge(parent, pivot, children) {
  const group = joint(parent, pivot, children);
  return group;
}

function arrow(parent, color, label) {
  const marker = new T.Group();
  marker.userData.label = label;
  const material = new T.MeshBasicMaterial({color});
  const shaft = new T.Mesh(new T.CylinderGeometry(.028, .028, .76, 9), material);
  shaft.position.y = .38;
  const head = new T.Mesh(new T.ConeGeometry(.085, .24, 10), material);
  head.position.y = .88;
  marker.add(shaft, head);
  parent.add(marker);
  const delta = new T.Vector3();
  return (from, to) => {
    delta.subVectors(to, from);
    const magnitude = delta.length();
    marker.visible = magnitude > .001;
    if (!marker.visible) return;
    marker.position.copy(from);
    marker.quaternion.setFromUnitVectors(yAxis, delta.normalize());
    marker.scale.setScalar(magnitude);
  };
}

function breathingCurve(mode, phase) {
  const peak = mode === 'forzada' ? .32 : .42;
  if (phase <= peak) return [rise(.5 * phase / peak), 'Inspiración'];
  if (mode !== 'forzada') {
    return [rise(.5 + .5 * (phase - peak) / (1 - peak)), 'Espiración'];
  }
  if (phase <= .84) {
    const fall = rise(.5 * (phase - peak) / (.84 - peak));
    return [1 - 1.42 * fall, 'Espiración forzada'];
  }
  return [-.42 * (1 - rise(.5 * (phase - .84) / .16)), 'Retorno al reposo'];
}

function deformSurface(mesh, weightFor, movePoint) {
  mesh.geometry = mesh.geometry.clone();
  mesh.userData.deforming = true;
  const position = mesh.geometry.attributes.position;
  const rest = position.array.slice();
  const weights = new Float32Array(position.count);
  const value = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    weights[i] = weightFor(value.fromArray(rest, i * 3));
  }
  return () => {
    for (let i = 0; i < position.count; i++) {
      value.fromArray(rest, i * 3);
      movePoint(value, weights[i]);
      position.setXYZ(i, value.x, value.y, value.z);
    }
    position.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingSphere();
    if (mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  };
}

function respiration(root, meshes, spec) {
  const bounds = sizeOf(root);
  const center = bounds.getCenter(new T.Vector3());
  const front = arrow(root, 0xf4b365, 'Aumento anteroposterior');
  const width = [-1, 1].map(() => arrow(root, 0x66d1c5, 'Aumento transversal'));
  const trachea = meshes.find(o => o.userData.label === 'Tráquea');
  const air = spec.page === 99 && trachea ? arrow(root, 0x74d6ed, 'Sentido del flujo aéreo') : null;
  const airway = air ? pivotOf(trachea, 'top') : null;
  const ribs = meshes.filter(o => o.userData.role === 'rib').map(mesh => {
    const {side, level} = mesh.userData;
    const box = sizeOf(mesh);
    const {position} = mesh.geometry.attributes;
    const pivot = new T.Vector3();
    const point = new T.Vector3();
    const target = vec(side > 0 ? box.min.x : box.max.x, box.max.y, box.min.z);
    let nearest = Infinity;
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      const distance = point.distanceToSquared(target);
      if (distance < nearest) {
        pivot.copy(point);
        nearest = distance;
      }
    }
    const rig = hinge(root, pivot, [mesh]);
    return {side, level, pivot, rig};
  });
  const sternumMesh = meshes.find(o => o.userData.role === 'sternum');
  const sternumPivot = centerOf(sternumMesh);
  const sternum = hinge(root, sternumPivot, [sternumMesh]);
  const ribPosition = new T.Vector3();
  const sternumPosition = new T.Vector3();
  const cartilages = meshes.filter(o => o.userData.role === 'cartilage').map(mesh => {
    const {side, level} = mesh.userData;
    const rib = ribs.find(candidate => candidate.side === side && candidate.level === level);
    const box = sizeOf(mesh);
    const medial = side > 0 ? box.min.x : -box.max.x;
    const lateral = side > 0 ? box.max.x : -box.min.x;
    return deformSurface(mesh,
      p => T.MathUtils.smoothstep(p.x * side, medial, lateral),
      (p, attachment) => {
        ribPosition.copy(p).sub(rib.pivot).applyMatrix4(rib.rig.matrix);
        sternumPosition.copy(p).sub(sternumPivot).applyMatrix4(sternum.matrix);
        p.copy(sternumPosition).lerp(ribPosition, attachment);
      });
  });
  const lungs = ['derecho', 'izquierdo'].map(side => {
    const lobes = meshes.filter(mesh => mesh.userData.role === 'lung' && mesh.userData.label.endsWith(side));
    if (!lobes.length) return null;
    const box = new T.Box3();
    for (const lobe of lobes) box.union(sizeOf(lobe));
    const apex = box.getCenter(new T.Vector3());
    apex.y = box.max.y - .008;
    return hinge(root, apex, lobes);
  }).filter(Boolean);
  const diaphragm = meshes.find(o => o.userData.role === 'diaphragm');
  let moveDiaphragm;
  let diaphragmDepth = 0;
  let diaphragmWidth = 0;
  if (diaphragm) {
    const box = sizeOf(diaphragm);
    const size = box.getSize(new T.Vector3());
    const middle = box.getCenter(new T.Vector3());
    moveDiaphragm = deformSurface(diaphragm, p => {
      const medial = Math.abs((p.x - middle.x) / (.55 * size.x));
      const sagittal = Math.abs((p.z - middle.z) / (.61 * size.z));
      const dome = T.MathUtils.smoothstep(p.y, box.min.y + .2 * size.y, box.max.y);
      return dome * (1 - T.MathUtils.smoothstep(Math.hypot(medial, sagittal), .43, 1));
    }, (p, dome) => {
      p.y -= diaphragmDepth * dome;
      p.x += (p.x - middle.x) * diaphragmWidth * (1 - dome);
    });
  }

  return (mode, phase) => {
    const [volume, stage] = breathingCurve(mode, phase);
    const amount = volume * (mode === 'esfuerzo' ? 1.45 : 1);
    const pump = mode === 'balde' ? 0 : amount;
    const bucket = mode === 'bomba' ? 0 : amount;
    for (const {rig, side, level} of ribs) {
      const upper = 1 - range((level - 3) / 8, 0, 1);
      const lower = range((level - 2) / 8, 0, 1);
      rig.rotation.set(-(.027 + .076 * upper) * pump, 0,
        side * (.019 + .088 * lower) * bucket, 'XYZ');
      rig.updateMatrix();
    }
    sternum.position.copy(sternumPivot).add(vec(0, .009 * pump, .010 * pump));
    sternum.rotation.x = -.027 * pump;
    sternum.updateMatrix();
    for (const deform of cartilages) deform();
    for (const lung of lungs) lung.scale.set(1 + .044 * bucket, 1 + .060 * amount, 1 + .037 * pump);
    diaphragmDepth = .021 * amount;
    diaphragmWidth = .037 * bucket;
    moveDiaphragm?.();

    const sagittal = spec.page === 100 ? Math.max(0, pump) : 0;
    const lateral = spec.page === 100 ? Math.max(0, bucket) : 0;
    const frontBase = vec(center.x, center.y + .045, bounds.max.z + .013);
    front(frontBase, frontBase.clone().add(vec(0, .033 * sagittal, .035 * sagittal)));
    for (const [i, side] of [-1, 1].entries()) {
      const base = vec(side < 0 ? bounds.min.x - .005 : bounds.max.x + .005, center.y - .072, center.z);
      width[i](base, base.clone().add(vec(side * .048 * lateral, .015 * lateral, 0)));
    }
    if (air) {
      const airflow = breathingCurve(mode, Math.min(1, phase + .004))[0] -
        breathingCurve(mode, Math.max(0, phase - .004))[0];
      const tip = airway.clone().add(vec(0, .080 * Math.min(1, Math.abs(airflow) * 55), 0));
      if (airflow > 0) air(tip, airway);
      else air(airway, tip);
    }
    return stage;
  };
}

function spine(root, meshes, spec) {
  const pieces = meshes.filter(o => ['vertebra', 'disc'].includes(o.userData.role))
    .map(o => {
      const pivot = centerOf(o);
      return {rig: hinge(root, pivot, [o]), pivot};
    });
  const lowest = Math.min(...pieces.map(p => p.pivot.y));
  const height = Math.max(...pieces.map(p => p.pivot.y)) - lowest;
  const box = sizeOf(root);
  const mid = box.getCenter(new T.Vector3());
  const load = spec.page === 90 ? arrow(root, 0xef9c52, 'Dirección de la carga axial') : null;
  return (mode, phase) => {
    const amount = rise(phase);
    const angles = {flexion: .44, extension: -.34, lateral: .38, rotacion: .48};
    for (const {rig, pivot} of pieces) {
      const t = (pivot.y - lowest) / (height || 1);
      const bend = (angles[mode] || 0) * amount;
      rig.position.copy(pivot);
      rig.rotation.set(0, 0, 0);
      if (mode === 'lateral') {
        rig.rotation.z = -t * bend;
        rig.position.x += .5 * height * t * t * bend;
      } else if (mode === 'rotacion') {
        rig.rotation.y = t * bend;
      } else if (mode !== 'axial') {
        rig.rotation.x = t * bend;
        rig.position.z += .5 * height * t * t * bend;
        rig.position.y -= height * .17 * (t * bend) ** 2;
      }
    }
    if (load) {
      const tip = vec(mid.x, box.max.y - .010, mid.z + (mode === 'flexion' ? .5 * height * .44 * amount : 0));
      load(tip.clone().add(vec(0, .045 + .055 * amount, 0)), tip);
    }
  };
}

function bindInsertion(mesh, joint, weight) {
  mesh.updateMatrix();
  const local = mesh.matrix.clone();
  const inverse = local.clone().invert();
  const pivot = joint.position.clone();
  const moved = new T.Vector3();
  return deformSurface(mesh, weight, (vertex, amount) => {
    moved.copy(vertex).applyMatrix4(local).sub(pivot).applyMatrix4(joint.matrix).applyMatrix4(inverse);
    vertex.lerp(moved, amount);
  });
}

function elbow(root, meshes, page) {
  const radius = meshes.find(o => o.userData.label.startsWith('Radio'));
  const humerus = meshes.find(o => o.userData.label.startsWith('Húmero'));
  const ulna = meshes.find(o => o.userData.label.startsWith('Ulna'));
  const biceps = meshes.find(o => o.userData.label.startsWith('Bíceps'));
  const center = pivotOf(humerus, 'bottom', .04).lerp(pivotOf(ulna, 'top', .065), .55);
  const forearm = hinge(root, center, meshes.filter(o => o === radius || o === ulna || /^(Carpo|Metacarpo|Falanges|Flexores|Extensor de los dedos|Músculos intrínsecos)/.test(o.userData.label)));
  const muscles = meshes.filter(o => o === biceps || /^(Braquial|Braquiorradial|Tríceps)/.test(o.userData.label));
  const insertions = muscles.map(mesh => {
    const box = sizeOf(mesh);
    return bindInsertion(mesh, forearm, point =>
      1 - T.MathUtils.smoothstep(point.y, Math.max(box.min.y + .04 * (box.max.y - box.min.y), center.y - .035), center.y + .061));
  });
  if (page === 74) {
    const force = arrow(root, 0xe3aa58, 'Fuerza muscular');
    const parallel = arrow(root, 0xe6817b, 'Componente longitudinal');
    const perpendicular = arrow(root, 0x5ececa, 'Componente perpendicular');
    return (mode, phase) => {
      const angle = Math.PI / 4 + Math.PI / 2 * rise(phase);
      const start = center.clone().add(vec(-.038, -.060, .009));
      const axial = vec(0, .15 * Math.cos(angle), 0);
      const transverse = vec(0, 0, .15 * Math.sin(angle));
      force(start, start.clone().add(axial).add(transverse));
      const shift = vec(-.016, 0, 0);
      parallel(start.clone().add(shift), start.clone().add(shift).add(axial));
      perpendicular(start, start.clone().add(transverse));
    };
  }
  return (mode, phase) => {
    const amount = rise(phase);
    forearm.rotation.x = -1.44 * amount;
    forearm.updateMatrix();
    for (const apply of insertions) apply();
  };
}

function leg(root, meshes, modeType) {
  const matching = expression => meshes.filter(o => expression.test(o.userData.label));
  const femur = matching(/^Fémur/)[0];
  const tibia = matching(/^Tibia/)[0];
  const hip = pivotOf(femur, 'top', .055);
  const knee = pivotOf(femur, 'bottom', .06).lerp(pivotOf(tibia, 'top', .07), .5);
  const ankle = pivotOf(tibia, 'bottom', .015);
  const body = new T.Group();
  root.add(body);
  for (const mesh of meshes) body.attach(mesh);
  const thigh = joint(body, hip, matching(/^(Fémur|Cuádriceps|Patela|Bíceps femoral|Semitendinoso|Semimembranoso)/));
  const shank = joint(thigh, knee, matching(/^(Tibia|Fíbula|Gastrocnemio|Tibial anterior|Sóleo|Fibular largo)/));
  const neutralShankZ = shank.position.z;
  const foot = joint(shank, ankle, matching(/^(Astrágalo|Tarso|Músculos plantares)/));
  const pelvis = joint(body, hip, matching(/^(Glúteo|Hueso coxal)/));
  const kneeInsertions = matching(/^(Bíceps femoral|Semitendinoso|Semimembranoso)/)
    .map(mesh => bindInsertion(mesh, shank, point => 1 - T.MathUtils.smoothstep(point.y, knee.y - .016, knee.y + .105)));
  const ankleInsertions = matching(/^(Tibial anterior|Fibular largo|Sóleo|Gastrocnemio)/)
    .map(mesh => bindInsertion(mesh, foot, point => 1 - T.MathUtils.smoothstep(point.y, ankle.y + .01, ankle.y + .155)));
  return (mode, phase) => {
    const amount = rise(phase);
    body.position.set(0, 0, 0);
    thigh.rotation.set(0, 0, 0);
    shank.rotation.set(0, 0, 0);
    shank.position.z = neutralShankZ;
    foot.rotation.x = 0;
    pelvis.rotation.x = 0;
    if (modeType === 'joint') {
      if (mode === 'deslizamiento') shank.position.z += .019 * amount;
      else if (mode === 'giro') shank.rotation.y = .29 * amount;
      else shank.rotation.x = .68 * amount;
    } else if (mode === 'abierta') {
      shank.rotation.x = 1.08 * (1 - amount);
    } else {
      thigh.rotation.x = -.93 * amount;
      shank.rotation.x = 1.32 * amount;
      foot.rotation.x = -.39 * amount;
      pelvis.rotation.x = .35 * amount;
      const movingAnkle = root.worldToLocal(foot.getWorldPosition(new T.Vector3()));
      body.position.copy(ankle).sub(movingAnkle);
    }
    shank.updateMatrix();
    foot.updateMatrix();
    for (const apply of kneeInsertions) apply();
    for (const apply of ankleInsertions) apply();
  };
}

function loadBone(root, meshes) {
  const femur = meshes[0];
  const box = sizeOf(femur);
  const mid = centerOf(femur);
  const top = vec(mid.x, box.max.y - .018, mid.z);
  const bottom = vec(mid.x, box.min.y + .018, mid.z);
  const forces = [arrow(root, 0xf2ac61, 'Fuerza aplicada'),
    arrow(root, 0xf2ac61, 'Fuerza aplicada'), arrow(root, 0x66d6c5, 'Carga transversal')];
  return (mode, phase) => {
    const len = .045 + .065 * rise(phase);
    if (mode === 'traccion' || mode === 'compresion') {
      const dir = mode === 'traccion' ? 1 : -1;
      forces[0](top.clone().add(vec(0, -dir * len, 0)), top);
      forces[1](bottom.clone().add(vec(0, dir * len, 0)), bottom);
      forces[2](mid, mid);
    } else if (mode === 'torsion') {
      forces[0](top.clone().add(vec(-len, 0, .030)), top.clone().add(vec(0, 0, .030)));
      forces[1](bottom.clone().add(vec(len, 0, .030)), bottom.clone().add(vec(0, 0, .030)));
      forces[2](mid, mid);
    } else {
      const same = mode === 'flexion' ? -1 : 1;
      forces[0](top.clone().add(vec(-len, 0, 0)), top);
      forces[1](bottom.clone().add(vec(same * len, 0, 0)), bottom);
      if (mode === 'flexion') forces[2](mid.clone().add(vec(len, 0, 0)), mid);
      else forces[2](mid, mid);
    }
  };
}

function skeleton(root, meshes, spec) {
  const by = (role, side) => meshes.find(o => o.userData.role === role && (side == null || side === o.userData.side));
  const legs = [-1, 1].map(side => {
    const thigh = by('thigh', side);
    const shank = by('shank', side);
    const foot = by('foot', side);
    return {side, thigh, shank, foot, patella: by('patella', side),
      hip: pivotOf(thigh, 'top', .055),
      knee: pivotOf(thigh, 'bottom', .05).lerp(pivotOf(shank, 'top', .07), .45),
      ankle: pivotOf(shank, 'bottom', .022), toe: pivotOf(foot, 'bottom', .01)};
  });
  const arms = [-1, 1].map(side => {
    const arm = by('arm', side);
    const forearm = by('forearm', side);
    return {side, arm, forearm, hand: by('hand', side),
      shoulder: pivotOf(arm, 'top', .05),
      elbow: pivotOf(arm, 'bottom', .04).lerp(pivotOf(forearm, 'top', .055), .5)};
  });
  const head = by('head');
  const headPivot = pivotOf(head, 'bottom', .32);
  const ground = Math.min(...legs.map(l => l.toe.y));
  const lowerPivot = legs[0].hip.clone().lerp(legs[1].hip, .5);
  const body = new T.Group();
  root.add(body);
  for (const mesh of meshes) body.attach(mesh);
  const trunk = joint(body, lowerPivot, meshes.filter(o => !o.userData.side));
  const headRig = joint(trunk, headPivot, [head]);
  for (const l of legs) {
    l.upper = joint(body, l.hip, [l.thigh,l.patella]);
    l.lower = joint(l.upper, l.knee, [l.shank]);
    l.support = joint(l.lower, l.ankle, [l.foot]);
  }
  for (const a of arms) {
    a.upper = joint(trunk, a.shoulder, [a.arm]);
    a.lower = joint(a.upper, a.elbow, [a.forearm,a.hand]);
  }
  const forcePage = [9,66].includes(spec.page);
  const weight = forcePage ? arrow(root, 0xf1a26c, 'Peso corporal') : null;
  const reactions = forcePage ? legs.map(() => arrow(root, 0x64d7c7, 'Reacción del suelo')) : [];
  const feet = () => legs.map(l => root.worldToLocal(l.support.getWorldPosition(new T.Vector3())));
  return (mode, phase) => {
    const amount = rise(phase);
    body.position.set(0, 0, 0);
    body.rotation.set(0, 0, 0);
    trunk.rotation.set(0, 0, 0);
    headRig.rotation.x = 0;
    for (const l of legs) {
      l.upper.rotation.set(0,0,0);
      l.lower.rotation.x = 0;
      l.support.rotation.x = 0;
    }
    for (const a of arms) {
      a.upper.rotation.set(0,0,0);
      a.lower.rotation.x = 0;
    }

    if (mode === 'marcha' || mode === 'carrera') {
      const running = mode === 'carrera';
      const stanceLimit = running ? .37 : .62;
      const cycles = legs.map((l, i) => (phase + i * .5) % 1);
      for (const [i,l] of legs.entries()) {
        const t = cycles[i];
        const swing = t < stanceLimit ? 0 : Math.sin(Math.PI * (t - stanceLimit) / (1 - stanceLimit));
        const hip = (running ? .52 : .29) * -Math.cos(2 * Math.PI * (t + .055));
        const knee = (running ? .23 : .075) + (running ? 1.32 : .98) * swing;
        l.upper.rotation.x = hip;
        l.lower.rotation.x = knee;
        l.support.rotation.x = range(-hip - knee, -.52, .36);
        const a = arms[i];
        a.upper.rotation.x = -hip * .82;
        a.lower.rotation.x = (running ? -.9 : -.22) - .22 * (1 - Math.cos(2*Math.PI*t));
      }
      const positions = feet();
      const contacts = positions.filter((p,i)=>cycles[i]<stanceLimit);
      const supportHeight = Math.min(...(contacts.length ? contacts : positions).map(p=>p.y));
      body.position.y = legs[0].ankle.y - supportHeight + (contacts.length ? 0 : .065);
      if (weight) {
        const cm = lowerPivot.clone().add(vec(0, .13 + body.position.y, .07));
        weight(cm.clone().add(vec(0,.23,0)), cm);
        for (const [i,p] of positions.entries()) {
          const at = vec(p.x,ground,p.z);
          reactions[i](at, at.clone().add(vec(0, cycles[i]<stanceLimit ? .19 : 0, 0)));
        }
      }
    } else if (mode === 'altura') {
      for (const l of legs) {
        l.upper.rotation.x = -.78 * amount;
        l.lower.rotation.x = 1.08 * amount;
        l.support.rotation.x = -.30 * amount;
      }
      const first = feet()[0];
      body.position.copy(legs[0].ankle).sub(first);
      trunk.rotation.x = .20 * amount;
    } else if (mode === 'base') {
      for (const l of legs) l.upper.rotation.z = l.side * .22 * amount;
      body.position.y = legs[0].ankle.y - feet()[0].y;
    } else if (mode === 'sagital') {
      arms[0].upper.rotation.x = -1.35 * amount;
    } else if (mode === 'frontal') {
      arms[0].upper.rotation.z = -1.24 * amount;
    } else if (mode === 'transversal') {
      trunk.rotation.y = .49 * amount;
    } else if (mode === 'tobillo') {
      const p=vec(0,ground,legs[0].ankle.z);
      body.rotation.x=.13*amount;
      body.position.copy(p).sub(p.clone().applyEuler(body.rotation));
      for (const l of legs) l.support.rotation.x=-body.rotation.x;
    } else if (mode === 'cadera') {
      trunk.rotation.x = .35 * amount;
      for (const l of legs) l.upper.rotation.x = -.14 * amount;
      body.position.z = legs[0].ankle.z - feet()[0].z;
    } else if (mode === 'paso') {
      legs[0].upper.rotation.x = -.46 * amount;
      legs[0].lower.rotation.x = .52 * Math.sin(Math.PI * amount);
      legs[0].support.rotation.x = -legs[0].upper.rotation.x - legs[0].lower.rotation.x;
      trunk.rotation.x = .14 * amount;
    } else if (mode === 'primero') {
      headRig.rotation.x = .24 * amount;
    } else if (mode === 'segundo') {
      const toeZ = Math.max(...legs.map(l=>l.toe.z)) + .084;
      for (const l of legs) l.support.rotation.x = .46 * amount;
      body.position.y = (toeZ - legs[0].ankle.z) * Math.sin(.46 * amount);
      body.position.z = .021 * amount;
    } else if (mode === 'tercero') {
      arms[0].lower.rotation.x = -1.38 * amount;
    }
  };
}

export function createMotion(root, spec) {
  const meshes = [];
  root.traverse(object => { if (object.isMesh) meshes.push(object); });
  const known = {
    torax: () => respiration(root, meshes, spec),
    respiracion: () => respiration(root, meshes, spec),
    columna: () => spine(root, meshes, spec),
    lumbar: () => spine(root, meshes, spec),
    codo: () => elbow(root, meshes, spec.page),
    mmss: () => elbow(root, meshes, spec.page),
    hueso: () => loadBone(root, meshes),
    miembro: () => leg(root, meshes, 'leg'),
    mmii: () => leg(root, meshes, 'leg'),
    rodilla: () => leg(root, meshes, 'joint'),
    esqueleto: () => skeleton(root, meshes, spec),
  };
  return known[spec.file === 'hueso-largo' ? 'hueso' : spec.file]();
}

export function createPlayback(model) {
  const apply = model.userData.motion;
  if (!apply) return null;
  let mode;
  let phase = 0;
  let previous;
  let playing = false;
  let dirty = false;
  let listener = () => {};

  function render() {
    const stage = apply(mode, phase);
    model.updateMatrixWorld(true);
    listener(phase, stage);
    dirty = true;
  }

  return {
    setMode(name) {
      mode = name;
      phase = 0;
      render();
    },
    setPlaying(value) {
      playing = value;
      previous = undefined;
    },
    seek(value) {
      phase = value;
      render();
    },
    listen(callback) {
      listener = callback;
    },
    tick(time) {
      if (playing && mode) {
        if (previous !== undefined) {
          const period = {carrera: 2050, trote: 2450, marcha: 2950}[mode] ?? 4700;
          phase = (phase + Math.min(70, time - previous) / period) % 1;
          render();
        }
        previous = time;
      }
      const changed = dirty;
      dirty = false;
      return changed;
    }
  };
}
