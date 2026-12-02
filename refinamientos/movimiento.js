import * as T from 'three';
import { appendCostalMargin, costalHead, costalJointGuide } from './arco-costal.js?v=anclajes-1';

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

function arrow(parent, color, label, overlay = false) {
  const marker = new T.Group();
  marker.userData.label = label;
  const material = new T.MeshBasicMaterial({color, depthTest: !overlay, depthWrite: !overlay,
    transparent: overlay, toneMapped: !overlay});
  const shaft = new T.Mesh(new T.CylinderGeometry(.028, .028, .76, 9), material);
  shaft.position.y = .38;
  const head = new T.Mesh(new T.ConeGeometry(.085, .24, 10), material);
  head.position.y = .88;
  if (overlay) shaft.renderOrder = head.renderOrder = 6;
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

function breathingTransition(phase, start, end, from, to, stage) {
  const duration = end - start;
  const progress = (phase - start) / duration;
  const change = to - from;
  const volume = from + change * rise(.5 * progress);
  const speed = change * (.5 * Math.PI / duration) * Math.sin(Math.PI * progress);
  return [volume, stage, speed];
}

function breathingCurve(mode, phase) {
  const peak = mode === 'forzada' ? .32 : .42;
  if (phase <= peak) return breathingTransition(phase, 0, peak, 0, 1, 'Inspiración');
  if (mode !== 'forzada') return breathingTransition(phase, peak, 1, 1, 0, 'Espiración');
  if (phase <= .84) return breathingTransition(phase, peak, .84, 1, -.42, 'Espiración forzada');
  return breathingTransition(phase, .84, 1, -.42, 0, 'Retorno al reposo');
}

function deformSurface(mesh, weightFor, movePoint) {
  if (!mesh.userData.ownedGeometry) mesh.geometry = mesh.geometry.clone();
  mesh.userData.deforming = true;
  const position = mesh.geometry.attributes.position;
  const rest = position.array.slice();
  const weights = new Float32Array(position.count);
  const value = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    weights[i] = weightFor(value.fromArray(rest, i * 3), i);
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

function respiration(root, meshes, spec, vertebrae) {
  const bounds = sizeOf(root);
  const center = bounds.getCenter(new T.Vector3());
  const front = arrow(root, 0xf4b365, 'Aumento anteroposterior');
  const width = [-1, 1].map(() => arrow(root, 0x66d1c5, 'Aumento transversal'));
  const trachea = meshes.find(o => o.userData.label === 'Tráquea');
  const air = spec.page === 99 && trachea ? arrow(root, 0x74d6ed, 'Sentido del flujo aéreo') : null;
  const airway = air ? pivotOf(trachea, 'top') : null;
  const ribs = meshes.filter(o => o.userData.role === 'rib').map(mesh => {
    const {side, level} = mesh.userData;
    const pivot = costalHead(mesh, side);
    const rig = hinge(root, pivot, [mesh]);
    return {side, level, pivot, rig, mesh, matrix: new T.Matrix4()};
  });
  const showJoints = vertebrae ? costalJointGuide(root, ribs, vertebrae) : null;
  const sternumMesh = meshes.find(o => o.userData.role === 'sternum');
  const sternumPivot = centerOf(sternumMesh);
  const sternum = hinge(root, sternumPivot, [sternumMesh]);
  const ribPosition = new T.Vector3();
  const sternumPosition = new T.Vector3();
  const sternumMatrix = new T.Matrix4();
  const cartilages = meshes.filter(o => o.userData.role === 'cartilage').map(mesh => {
    const {side, level} = mesh.userData;
    const rib = ribs.find(candidate => candidate.side === side && candidate.level === level);
    const box = sizeOf(mesh);
    const medial = side > 0 ? box.min.x : -box.max.x;
    const lateral = side > 0 ? box.max.x : -box.min.x;
    return {mesh, side, level, rib, weight: p => T.MathUtils.smoothstep(p.x * side, medial, lateral)};
  });
  appendCostalMargin(root, ribs, cartilages);
  const origin = new T.Matrix4();
  for (const cartilage of cartilages) {
    cartilage.upper = cartilage.parent ? new T.Matrix4() : sternumMatrix;
    cartilage.deform = deformSurface(cartilage.mesh, cartilage.weight, (p, attachment) => {
      ribPosition.copy(p).applyMatrix4(cartilage.rib.matrix);
      sternumPosition.copy(p).applyMatrix4(cartilage.upper);
      p.copy(sternumPosition).lerp(ribPosition, attachment);
    });
  }
  let expansion = 0;
  let elevation = 0;
  const intercostals = meshes.filter(mesh => mesh.userData.role === 'intercostal').map(mesh =>
    deformSurface(mesh, p => T.MathUtils.smoothstep(Math.abs(p.x), .016, .126), (p, outward) => {
      p.y += elevation * (.22 + .78 * outward);
      p.x += p.x * expansion * (.16 + .84 * outward);
      p.z += elevation * T.MathUtils.smoothstep(p.z, .055, .189);
    }));

  const highlights = spec.page === 100 ? [...ribs, {mesh: sternumMesh, level: 0}].map(({mesh, level}) => {
    const material = mesh.material.clone();
    material.onBeforeCompile = mesh.material.onBeforeCompile;
    material.customProgramCacheKey = mesh.material.customProgramCacheKey;
    mesh.material = material;
    mesh.userData.ownedMaterial = true;
    return {material, level};
  }) : [];
  let lastMode;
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
  const diaphragmGuide = diaphragm ? new T.Group() : null;
  if (diaphragmGuide) {
    diaphragmGuide.userData.tissue = 'soft';
    diaphragmGuide.userData.role = 'diaphragm-guide';
    root.add(diaphragmGuide);
  }
  const domeArrow = diaphragmGuide ? arrow(diaphragmGuide, 0x74d6ed, 'Desplazamiento del diafragma') : null;
  let domeReference;
  let moveDiaphragm;
  let diaphragmDepth = 0;
  let diaphragmWidth = 0;
  if (diaphragm) {
    const box = sizeOf(diaphragm);
    const size = box.getSize(new T.Vector3());
    const middle = box.getCenter(new T.Vector3());
    domeReference = vec(middle.x, box.max.y, box.max.z + .014);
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
    if (mode !== lastMode) {
      for (const {material, level} of highlights) {
        const show = (mode === 'bomba' && level <= 5) || (mode === 'balde' && level >= 6 && level <= 10);
        material.color.setHex(show ? 0x83c6c3 : 0xffffff);
      }
      lastMode = mode;
    }
    const posterior = mode === 'anclajes-costales';
    const [volume, stage, speed] = breathingCurve(mode, phase);
    const amount = volume * (mode === 'esfuerzo' ? 1.45 : 1);
    const pump = mode === 'balde' ? 0 : amount;
    const bucket = mode === 'bomba' ? 0 : amount;
    for (const {rig, side, level, pivot, matrix} of ribs) {
      const upper = 1 - range((level - 3) / 8, 0, 1);
      const lower = range((level - 2) / 8, 0, 1);
      rig.rotation.set(-(.027 + .076 * upper) * pump, 0,
        side * (.019 + .088 * lower) * bucket, 'XYZ');
      rig.updateMatrix();
      matrix.multiplyMatrices(rig.matrix, origin.makeTranslation(-pivot.x, -pivot.y, -pivot.z));
    }
    showJoints?.(posterior);
    sternum.position.copy(sternumPivot).add(vec(0, .009 * pump, .010 * pump));
    sternum.rotation.x = -.027 * pump;
    sternum.updateMatrix();
    sternumMatrix.multiplyMatrices(sternum.matrix,
      origin.makeTranslation(-sternumPivot.x, -sternumPivot.y, -sternumPivot.z));
    for (const cartilage of cartilages) {
      if (cartilage.parent) {
        const {upper, rib} = cartilage.parent;
        const e = cartilage.upper.elements;
        for (let j = 0; j < e.length; j++) {
          e[j] = T.MathUtils.lerp(upper.elements[j], rib.matrix.elements[j], cartilage.parentWeight);
        }
      }
      cartilage.deform();
    }
    elevation = .007 * amount;
    expansion = .039 * bucket;
    for (const deform of intercostals) deform();
    for (const lung of lungs) lung.scale.set(1 + .044 * bucket, 1 + .060 * amount, 1 + .037 * pump);
    diaphragmDepth = .021 * amount;
    diaphragmWidth = .037 * bucket;
    moveDiaphragm?.();
    if (domeArrow) {
      const start = domeReference.clone().add(vec(0, -diaphragmDepth + .012, 0));
      const end = start.clone().add(vec(0, -.048 * Math.min(1, Math.abs(speed) * .88), 0));
      if (speed >= 0) domeArrow(start, end);
      else domeArrow(end, start);
    }

    const sagittal = spec.page === 100 && !posterior ? Math.max(0, pump) : 0;
    const lateral = spec.page === 100 && !posterior ? Math.max(0, bucket) : 0;
    const frontBase = vec(center.x, center.y + .045, bounds.max.z + .013);
    front(frontBase, frontBase.clone().add(vec(0, .033 * sagittal, .035 * sagittal)));
    for (const [i, side] of [-1, 1].entries()) {
      const base = vec(side < 0 ? bounds.min.x - .005 : bounds.max.x + .005, center.y - .072, center.z);
      width[i](base, base.clone().add(vec(side * .048 * lateral, .015 * lateral, 0)));
    }
    if (air && posterior) air(airway, airway);
    if (air && !posterior) {
      const distance = .080 * Math.min(1, Math.abs(speed) / 4);
      const tip = airway.clone().add(vec(0, distance, 0));
      if (speed > 0) air(tip, airway);
      else air(airway, tip);
      if (Math.abs(speed) < 1e-8) {
        return (volume > .5 ? 'Fin de inspiración' : 'Reposo al final de la espiración')
          + ' · Presión alveolar igual a la atmosférica';
      }
      return speed > 0
        ? 'Inspiración · Aumenta el volumen · Presión alveolar menor que la atmosférica'
        : 'Espiración pasiva · Disminuye el volumen · Presión alveolar mayor que la atmosférica';
    }
    return stage;
  };
}

function lumbarLoad(root, box, pivot) {
  const mid = box.getCenter(new T.Vector3());
  const axial = arrow(root, 0xef9c52, 'Dirección de la carga axial');
  const frame = new T.Group();
  root.add(frame);
  const weight = arrow(frame, 0xef9c52, 'Peso de la carga externa');
  const material = new T.MeshBasicMaterial({color: 0x68cebd, toneMapped: false});
  const bar = new T.Mesh(new T.CylinderGeometry(.002, .002, 1, 12), material);
  bar.rotation.x = Math.PI / 2;
  bar.userData = {label: 'Brazo de momento de la carga externa', ownedGeometry: true, ownedMaterial: true};
  frame.add(bar);
  const ends = [0, 1].map(index => {
    const marker = new T.Mesh(new T.SphereGeometry(.005, 14, 10), material);
    marker.userData = {
      label: index ? 'Línea de acción del peso' : 'Referencia del segmento lumbar inferior',
      ownedGeometry: true,
    };
    frame.add(marker);
    return marker;
  });
  const load = new T.Mesh(new T.BoxGeometry(.037, .037, .037),
    new T.MeshStandardMaterial({color: 0x7188a2, roughness: .45}));
  load.userData = {label: 'Carga externa · Esquema', ownedGeometry: true, ownedMaterial: true};
  frame.add(load);

  return (mode, amount) => {
    const loaded = mode === 'flexion';
    frame.visible = loaded;
    const tip = vec(mid.x, box.max.y - .010, mid.z);
    axial(mode === 'axial' ? tip.clone().add(vec(0, .045 + .055 * amount, 0)) : tip, tip);
    if (!loaded) return;

    const x = box.max.x + .012;
    const distance = .055 + .064 * amount;
    const start = vec(x, pivot.y, pivot.z);
    const finish = start.clone().add(vec(0, 0, distance));
    ends[0].position.copy(start);
    ends[1].position.copy(finish);
    bar.position.copy(start).lerp(finish, .5);
    bar.scale.y = distance;
    const application = finish.clone().add(vec(0, .071, 0));
    load.position.copy(application);
    weight(application, finish);
  };
}

function spine(root, meshes, spec) {
  const pieces = meshes.filter(o => ['vertebra', 'disc'].includes(o.userData.role))
    .map(o => {
      const pivot = centerOf(o);
      return {rig: hinge(root, pivot, [o]), pivot, role: o.userData.role};
    });
  const lowest = Math.min(...pieces.map(p => p.pivot.y));
  const height = Math.max(...pieces.map(p => p.pivot.y)) - lowest;
  const box = sizeOf(root);
  const load = spec.page === 90
    ? lumbarLoad(root, box, pieces.find(piece => piece.pivot.y === lowest).pivot) : null;
  return (mode, phase) => {
    const amount = rise(phase);
    const angles = {flexion: .44, 'flexion-libre': .44, extension: -.34, lateral: .38, rotacion: .48};
    for (const {rig, pivot, role} of pieces) {
      const t = (pivot.y - lowest) / (height || 1);
      const bend = (angles[mode] || 0) * amount;
      rig.position.copy(pivot);
      rig.rotation.set(0, 0, 0);
      rig.scale.set(1, 1, 1);
      if (mode === 'axial') {
        const travel = .0019 * amount;
        rig.position.y -= (pivot.y - lowest) / Math.max(height, .001) * 5 * travel;
        if (role === 'disc') rig.scale.y = 1 - .125 * amount;
      } else if (mode === 'lateral') {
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
    load?.(mode, amount);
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

function shaftInclination(mesh, towardShoulder) {
  const {position} = mesh.geometry.attributes;
  const bounds = new T.Box3().setFromBufferAttribute(position);
  const span = bounds.max.y - bounds.min.y;
  const points = [new T.Vector3(), new T.Vector3()];
  const counts = [0, 0];
  const sample = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    sample.fromBufferAttribute(position, i);
    const fraction = (sample.y - bounds.min.y) / span;
    const section = Math.abs(fraction - .25) < .07 ? 0
      : Math.abs(fraction - .72) < .07 ? 1 : -1;
    if (section === -1) continue;
    points[section].add(sample);
    counts[section]++;
  }
  if (counts.some(count => count === 0)) return towardShoulder ? 0 : Math.PI;
  points.forEach((sum, section) => sum.divideScalar(counts[section]));
  const direction = points[1].sub(points[0]).multiplyScalar(towardShoulder ? 1 : -1);
  return Math.atan2(direction.z, direction.y);
}

function goniometer(root, center, humerus, radius) {
  const gauge = new T.Group();
  gauge.userData.label = 'Goniómetro · Eje lateral a la altura del codo';
  gauge.position.copy(center);
  // Keep the dial on the extension of the joint axis, outside the distal humerus.
  gauge.position.x = sizeOf(humerus).min.x - .010;
  const humeralAngle = shaftInclination(humerus, true);
  const radialAngle = shaftInclination(radius, false);
  const metal = new T.MeshStandardMaterial({color: 0x8b9698, metalness: .65, roughness: .34});
  const graduated = new T.MeshStandardMaterial({color: 0x9ba8ab, opacity: .80, transparent: true,
    metalness: .18, roughness: .54, side: T.DoubleSide, depthWrite: false});
  const ink = new T.MeshBasicMaterial({color: 0x263c44, side: T.DoubleSide});
  const fixedMaterial = new T.MeshStandardMaterial({color: 0xd5ac6e, metalness: .40, roughness: .33});
  const mobileMaterial = new T.MeshStandardMaterial({color: 0x76c1b9, metalness: .28, roughness: .32});
  const ring = new T.Mesh(new T.RingGeometry(.024, .055, 52, 1, -.10, Math.PI + .20), graduated);
  ring.rotation.set(0, Math.PI / 2, Math.PI / 2, 'XYZ');
  const dial = new T.Group();
  dial.rotation.x = radialAngle - Math.PI;
  dial.add(ring);
  gauge.add(dial);
  const marker = new T.Mesh(new T.CylinderGeometry(.007, .007, .008, 24), metal);
  marker.rotation.z = Math.PI / 2;
  gauge.add(marker);
  for (let i = 0; i <= 18; i++) {
    const angle = i * Math.PI / 18;
    const scale = new T.Mesh(new T.BoxGeometry(.0011, i % 3 ? .004 : .009, .00135), ink);
    scale.rotation.x = angle;
    scale.position.set(-.0025, Math.cos(angle) * .050, Math.sin(angle) * .050);
    dial.add(scale);
  }
  const ruler = (name, color, length) => {
    const arm = new T.Group();
    arm.userData.label = name;
    const body = new T.Mesh(new T.BoxGeometry(.004, length, .012), color);
    body.position.y = length / 2;
    arm.add(body);
    gauge.add(arm);
    return arm;
  };
  const fixed = ruler('Brazo fijo · Eje longitudinal del húmero', fixedMaterial, .172);
  fixed.rotation.x = humeralAngle;
  const moving = ruler('Brazo móvil · Eje longitudinal del radio', mobileMaterial, .175);
  moving.rotation.x = radialAngle;
  const ownedMaterials = new Set();
  gauge.traverse(part => {
    if (!part.isMesh) return;
    part.userData.ownedGeometry = true;
    part.userData.ownedMaterial = !ownedMaterials.has(part.material);
    ownedMaterials.add(part.material);
  });
  root.add(gauge);
  return radians => { moving.rotation.x = radialAngle - radians; };
}

function lateralLandmark(bone, includes) {
  const point = new T.Vector3();
  const candidate = new T.Vector3();
  let mostLateral = Infinity;
  const {position} = bone.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    candidate.fromBufferAttribute(position, i);
    if (candidate.x >= mostLateral || !includes(candidate)) continue;
    mostLateral = candidate.x;
    point.copy(candidate);
  }
  return Number.isFinite(mostLateral) ? bone.localToWorld(point) : null;
}

function elbowLandmarks(scapula, humerus, radius, center) {
  const mark = (label, bone, point, color) => {
    if (!point) return;
    const locator = new T.Mesh(new T.SphereGeometry(.006, 14, 10), new T.MeshBasicMaterial({
      color, toneMapped: false, transparent: true, depthTest: false, depthWrite: false,
    }));
    locator.position.copy(bone.worldToLocal(point));
    locator.userData = {label, overlayLabel: true, tissue: 'support', ownedGeometry: true, ownedMaterial: true};
    locator.renderOrder = 12;
    bone.add(locator);
  };
  if (scapula) {
    const top = sizeOf(scapula).max.y;
    mark('Acromion · Referencia proximal del brazo fijo', scapula,
      lateralLandmark(scapula, p => p.y > top - .026 && p.z > .035), 0xefba70);
  }
  mark('Epicóndilo lateral · Referencia del eje del goniómetro', humerus,
    lateralLandmark(humerus, p => Math.abs(p.y - center.y) < .016 && Math.abs(p.z - center.z) < .015), 0xeda59b);
  const distal = sizeOf(radius).min.y;
  mark('Apófisis estiloides del radio · Referencia distal del brazo móvil', radius,
    lateralLandmark(radius, p => p.y < distal + .011), 0x72d7c7);
}

function elbow(root, meshes, page) {
  const radius = meshes.find(o => o.userData.label.startsWith('Radio'));
  const humerus = meshes.find(o => o.userData.label.startsWith('Húmero'));
  const ulna = meshes.find(o => o.userData.label.startsWith('Ulna'));
  const biceps = meshes.find(o => o.userData.label.startsWith('Bíceps'));
  const center = pivotOf(humerus, 'bottom', .04).lerp(pivotOf(ulna, 'top', .065), .55);
  const withGauge = [33, 38, 39].includes(page);
  // Calibration for the mmss atlas mesh: sagittal center selected to limit the
  // drift of the radial head and proximal ulna relative to the distal humerus.
  if (withGauge) center.setY(1.043).setZ(.0721);
  const gauge = withGauge ? goniometer(root, center, humerus, radius) : null;
  if (gauge) elbowLandmarks(meshes.find(o => o.userData.label.startsWith('Escápula')), humerus, radius, center);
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
    const flexion = 1.46 * amount;
    forearm.rotation.x = -flexion;
    forearm.updateMatrix();
    for (const apply of insertions) apply();
    if (gauge) {
      gauge(flexion);
      return 'Flexión ilustrada · ' + Math.round(T.MathUtils.radToDeg(flexion)) + '°';
    }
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

function twistArrow(root, base, direction) {
  const handle = new T.Group();
  handle.userData.label = 'Sentido del momento de torsión';
  handle.position.copy(base);
  const radius = .055;
  const material = new T.MeshStandardMaterial({color: 0xd69b55, roughness: .43});
  const points = Array.from({length: 29}, (_, i) => {
    const angle = direction * i / 28 * Math.PI * 1.48;
    return vec(radius * Math.cos(angle), 0, radius * Math.sin(angle));
  });
  const arc = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points), 28, .0028, 8), material);
  const tip = new T.Mesh(new T.ConeGeometry(.008, .020, 12), material);
  tip.position.copy(points.at(-1));
  const tangent = points.at(-1).clone().sub(points.at(-2)).normalize();
  tip.quaternion.setFromUnitVectors(yAxis, tangent);
  handle.add(arc, tip);
  root.add(handle);
  return handle;
}

function sectionEdge(mesh, height, side) {
  const {position} = mesh.geometry.attributes;
  const sample = new T.Vector3();
  const result = new T.Vector3();
  let best = -Infinity;
  for (let i = 0; i < position.count; i++) {
    sample.fromBufferAttribute(position, i);
    if (Math.abs(sample.y - height) > .004) continue;
    const score = side * sample.x;
    if (score <= best) continue;
    best = score;
    result.copy(sample);
  }
  return Number.isFinite(best) ? result : null;
}

function loadBone(root, meshes) {
  const femur = meshes[0];
  const box = sizeOf(femur);
  const mid = centerOf(femur);
  const top = vec(mid.x, box.max.y - .018, mid.z);
  const bottom = vec(mid.x, box.min.y + .018, mid.z);
  const forces = [arrow(root, 0xf2ac61, 'Fuerza aplicada'),
    arrow(root, 0xf2ac61, 'Fuerza aplicada')];
  const torque = twistArrow(root, top, -1);
  const fixtureMaterial = new T.MeshStandardMaterial({color: 0x788999, roughness: .48});
  const clamp = new T.Mesh(new T.BoxGeometry(.086, .028, .080), fixtureMaterial);
  clamp.position.copy(bottom).add(vec(0, -.018, 0));
  clamp.userData = {label: 'Mordaza · Extremo distal fijo', ownedGeometry: true, ownedMaterial: true};
  root.add(clamp);
  const contacts = [top, bottom].map(end => sectionEdge(femur, end.y, -1) ?? end);
  const supports = contacts.map(contact => {
    const support = new T.Mesh(new T.ConeGeometry(.023, .045, 4), fixtureMaterial);
    support.position.copy(contact).add(vec(-.0225, 0, 0));
    support.rotation.z = -Math.PI / 2;
    support.userData = {label: 'Apoyo de flexión', ownedGeometry: true};
    root.add(support);
    return support;
  });
  clamp.userData.ownedMaterial = true;
  const span = contacts[0].y - contacts[1].y;
  const loadHeight = contacts[1].y + span / 2;
  const loadPoint = sectionEdge(femur, loadHeight, 1) ?? vec(mid.x, loadHeight, mid.z);
  loadPoint.y = loadHeight;
  const bending = (height, amount) => {
    const fraction = T.MathUtils.clamp((height - contacts[1].y) / span, 0, 1);
    return -.033 * 4 * fraction * (1 - fraction) * amount;
  };
  const fibers = [
    [-1, 0xf78476, 'Cara convexa · Tracción'],
    [1, 0x79d7ff, 'Cara cóncava · Compresión'],
  ].map(([side, color, label]) => {
    const samples = [.30, .40, .50, .60, .70].map(fraction => {
      const y = contacts[1].y + span * fraction;
      return sectionEdge(femur, y, side) ?? vec(mid.x + .013 * side, y, mid.z);
    });
    const material = new T.MeshBasicMaterial({color, toneMapped: false, depthTest: false,
      depthWrite: false, transparent: true});
    const links = samples.slice(1).map((_, i) => {
      const line = new T.Mesh(new T.CylinderGeometry(.0027, .0027, 1, 10), material);
      line.userData = {label, overlayLabel: true, ownedGeometry: true, ownedMaterial: i === 0};
      line.renderOrder = 10;
      root.add(line);
      return line;
    });
    return {samples, links};
  });
  const bendingLoad = arrow(root, 0xf2ac61, 'Carga transversal aplicada', true);
  const bendingReactions = contacts.map((_, i) => arrow(root, 0x66d6c5,
    'Reacción del apoyo ' + (i === 0 ? 'proximal' : 'distal'), true));
  let load = 0;
  let kind;
  const deform = deformSurface(femur, p =>
    2 * T.MathUtils.inverseLerp(box.min.y, box.max.y, p.y) - 1,
  (p, t) => {
    if (kind === 'traccion' || kind === 'compresion') {
      const sign = kind === 'traccion' ? 1 : -1;
      p.y = mid.y + (p.y - mid.y) * (1 + sign * .063 * load);
      p.x = mid.x + (p.x - mid.x) * (1 - sign * .042 * load);
      p.z = mid.z + (p.z - mid.z) * (1 - sign * .042 * load);
    } else if (kind === 'cizalla') {
      p.x += .022 * t * load;
    } else if (kind === 'flexion') {
      p.x += bending(p.y, load);
    } else if (kind === 'torsion') {
      const angle = .56 * Math.max(0, (p.y - bottom.y) / (top.y - bottom.y)) * load;
      const dx = p.x - mid.x;
      const dz = p.z - mid.z;
      p.x = mid.x + dx * Math.cos(angle) + dz * Math.sin(angle);
      p.z = mid.z + dz * Math.cos(angle) - dx * Math.sin(angle);
    }
  });
  return (mode, phase) => {
    load = rise(phase);
    kind = mode;
    deform();
    const len = .038 + .074 * load;
    torque.visible = clamp.visible = mode === 'torsion';
    torque.rotation.y = .56 * load;
    const flexing = mode === 'flexion';
    for (const support of supports) support.visible = flexing;
    for (const {samples, links} of fibers) {
      const positions = flexing ? samples.map(point => point.clone().add(vec(bending(point.y, load), 0, 0))) : [];
      for (const [i, line] of links.entries()) {
        line.visible = flexing;
        if (!flexing) continue;
        const a = positions[i], b = positions[i + 1];
        const direction = b.clone().sub(a);
        line.position.copy(a).lerp(b, .5);
        line.scale.y = direction.length();
        line.quaternion.setFromUnitVectors(yAxis, direction.normalize());
      }
    }
    for (const link of [...forces, bendingLoad, ...bendingReactions]) link(mid, mid);
    if (mode === 'traccion') {
      forces[0](top, top.clone().add(vec(0, len, 0)));
      forces[1](bottom, bottom.clone().add(vec(0, -len, 0)));
    } else if (mode === 'compresion') {
      forces[0](top.clone().add(vec(0, len, 0)), top);
      forces[1](bottom.clone().add(vec(0, -len, 0)), bottom);
    } else if (mode === 'cizalla') {
      forces[0](top.clone().add(vec(-len, 0, 0)), top);
      forces[1](bottom.clone().add(vec(len, 0, 0)), bottom);
    } else if (flexing) {
      const loadedSide = loadPoint.clone().add(vec(bending(loadHeight, load), 0, 0));
      bendingLoad(loadedSide.clone().add(vec(len, 0, 0)), loadedSide);
      for (const [i, contact] of contacts.entries()) {
        bendingReactions[i](contact, contact.clone().add(vec(len / 2, 0, 0)));
      }
    }
    return phase <= .5 ? 'Aumenta la carga · Deformación amplificada'
      : 'Disminuye la carga · Deformación amplificada';
  };
}

function leverArm(root, color, label) {
  const line = new T.Mesh(new T.CylinderGeometry(.004, .004, 1, 12),
    new T.MeshBasicMaterial({color, toneMapped: false, depthTest: false, depthWrite: false, transparent: true}));
  line.userData = {label, ownedGeometry: true, ownedMaterial: true};
  line.renderOrder = 6;
  root.add(line);
  return (pivot, application, direction) => {
    const nearest = application.clone().addScaledVector(direction, pivot.clone().sub(application).dot(direction));
    const delta = nearest.clone().sub(pivot);
    const distance = delta.length();
    line.visible = distance > .001;
    if (!line.visible) return;
    line.position.copy(pivot).lerp(nearest, .5);
    line.quaternion.setFromUnitVectors(yAxis, delta.divideScalar(distance));
    line.scale.y = distance;
  };
}

function verticesInRoot(root, mesh) {
  mesh.updateWorldMatrix(true, false);
  const positions = mesh.geometry.attributes.position;
  return Array.from({length: positions.count}, (_, index) =>
    root.worldToLocal(mesh.localToWorld(new T.Vector3().fromBufferAttribute(positions, index))));
}

function wristFit(root, forearm, hand) {
  const radiusSide = forearm.userData.side;
  const forearmVertices = verticesInRoot(root, forearm);
  const handVertices = verticesInRoot(root, hand);
  const armBounds = new T.Box3().setFromPoints(forearmVertices);
  const handBounds = new T.Box3().setFromPoints(handVertices);
  const wristLimit = armBounds.min.y + armBounds.getSize(new T.Vector3()).y * .13;
  const radiusLimit = armBounds.getCenter(new T.Vector3()).x;
  const carpalLimit = handBounds.max.y - handBounds.getSize(new T.Vector3()).y * .26;
  let closest = Infinity;
  const shift = new T.Vector3();
  for (const radial of forearmVertices.filter(v => v.y < wristLimit && (v.x - radiusLimit) * radiusSide > 0)) {
    for (const carpal of handVertices.filter(v => v.y > carpalLimit)) {
      const distance = radial.distanceToSquared(carpal);
      if (distance >= closest) continue;
      closest = distance;
      shift.subVectors(radial, carpal);
    }
  }
  const length = shift.length();
  const clearance = .004;
  if (length > clearance) hand.position.addScaledVector(shift, 1 - clearance / length);
}

function forefootContact(root, leg) {
  const points = verticesInRoot(root, leg.foot);
  const box = new T.Box3().setFromPoints(points);
  const front = points.filter(point => point.z > box.min.z + .65 * (box.max.z - box.min.z));
  const support = front.reduce((lowest, point) => point.y < lowest.y ? point : lowest);
  return {points, support, ground: box.min.y};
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
  let stance;
  let floor;
  if (spec.page === 77) {
    for (const arm of arms) wristFit(root, arm.forearm, arm.hand);
    stance = forefootContact(root, legs[0]);
    floor = new T.Mesh(new T.BoxGeometry(.36, .003, .31),
      new T.MeshBasicMaterial({color: 0x459c91, transparent: true, opacity: .54, depthWrite: false}));
    floor.position.set(0, stance.ground - .0015, stance.support.z - .07);
    floor.userData = {label: 'Superficie de apoyo del antepié', ownedGeometry: true, ownedMaterial: true};
    root.add(floor);
  }
  const forcePage = [9,66].includes(spec.page);
  const weight = forcePage ? arrow(root, 0xf1a26c, 'Peso corporal') : null;
  const reactions = forcePage ? legs.map(() => arrow(root, 0x64d7c7, 'Reacción del suelo')) : [];
  const feet = () => legs.map(l => root.worldToLocal(l.support.getWorldPosition(new T.Vector3())));
  const lever = spec.page === 77 ? {
    muscle: arrow(root, 0x87cfc4, 'Dirección de la fuerza muscular', true),
    resistance: arrow(root, 0xf1a471, 'Dirección de la resistencia', true),
    effortArm: leverArm(root, 0x87cfc4, 'Brazo de momento de la fuerza muscular'),
    resistanceArm: leverArm(root, 0xf1a471, 'Brazo de momento de la resistencia'),
    fulcrum: new T.Mesh(new T.SphereGeometry(.022, 18, 12),
      new T.MeshStandardMaterial({color: 0xefd27d, roughness: .54})),
  } : null;
  if (lever) {
    lever.fulcrum.userData = {label: 'Eje o punto de apoyo', ownedGeometry: true, ownedMaterial: true};
    root.add(lever.fulcrum);
  }
  return (mode, phase) => {
    const amount = rise(phase);
    if (floor) floor.visible = mode === 'segundo';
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
      const angle = .46 * amount;
      for (const leg of legs) leg.support.rotation.x = angle;
      const ankle = legs[0].ankle;
      const sine = Math.sin(angle);
      const cosine = Math.cos(angle);
      const soleHeight = point => ankle.y + (point.y - ankle.y) * cosine - (point.z - ankle.z) * sine;
      const lowest = stance.points.reduce((y, point) => Math.min(y, soleHeight(point)), Infinity);
      body.position.y = stance.ground - lowest;
      body.position.z = stance.support.z - ankle.z
        - (stance.support.y - ankle.y) * sine - (stance.support.z - ankle.z) * cosine;
    } else if (mode === 'tercero') {
      arms[0].lower.rotation.x = -1.38 * amount;
    }
    if (lever) {
      const visual = .095 + .065 * amount;
      let axis;
      let force;
      let weightAt;
      let description;
      if (mode === 'primero') {
        axis = headPivot.clone();
        force = axis.clone().add(vec(0, .025, -.085));
        weightAt = axis.clone().add(vec(0, .13, .080));
        description = 'Primer género · El eje queda entre fuerza y resistencia';
      } else if (mode === 'segundo') {
        axis = vec(stance.support.x, stance.ground, stance.support.z);
        force = legs[0].ankle.clone().add(body.position).add(vec(0, .025, -.042));
        weightAt = legs[0].ankle.clone().add(body.position).add(vec(0, .15, .017));
        description = 'Segundo género · La resistencia queda entre eje y fuerza';
      } else {
        const arm = arms[0];
        axis = arm.elbow.clone();
        arm.lower.updateWorldMatrix(true, true);
        force = root.worldToLocal(arm.lower.localToWorld(vec(0, -.046, 0)));
        weightAt = root.worldToLocal(centerOf(arm.hand));
        description = 'Tercer género · La fuerza queda entre eje y resistencia';
      }
      const profileX = axis.x + .065;
      axis.x = force.x = weightAt.x = profileX;
      lever.fulcrum.position.copy(axis);
      const downward = vec(0, -1, 0);
      const effortDirection = mode === 'primero' ? downward.clone() : yAxis.clone();
      if (mode === 'tercero') {
        effortDirection.copy(arms[0].shoulder).sub(force);
        effortDirection.x = 0;
        effortDirection.normalize();
      }
      lever.muscle(force.clone().addScaledVector(effortDirection, -visual), force);
      lever.resistance(weightAt.clone().addScaledVector(downward, -visual), weightAt);
      lever.effortArm(axis, force, effortDirection);
      lever.resistanceArm(axis, weightAt, downward);
      return description;
    }
  };
}

export function createMotion(root, spec, vertebrae) {
  const meshes = [];
  root.traverse(object => { if (object.isMesh) meshes.push(object); });
  const known = {
    torax: () => respiration(root, meshes, spec, vertebrae),
    respiracion: () => respiration(root, meshes, spec, vertebrae),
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
          const period = {carrera: 2050, trote: 2450, marcha: 2950}[mode.replace(/-cinturas$/, '')] ?? 4700;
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
