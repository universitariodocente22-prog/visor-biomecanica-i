import * as T from 'three';

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const up = v(0, 1, 0);
const smooth = x => T.MathUtils.smoothstep(x, 0, 1);
const cyan = 0x69c7bd;
const gold = 0xe8b969;
const regions = [
  ['cervical', /cervical/i, 0x8bbfdf, 'Cervical · C1–C7'],
  ['toracica', /torácica/i, 0x6cbfb5, 'Torácica · T1–T12'],
  ['lumbar', /lumbar/i, 0xe3b477, 'Lumbar · L1–L5'],
  ['sacra', /sacro|cóccix/i, 0xb6a4d2, 'Sacro y extremo coccígeo'],
];

function line(host, color, label, radius = .003, overlay = false) {
  const material = new T.MeshBasicMaterial({color, depthTest: !overlay, depthWrite: !overlay,
    toneMapped: !overlay});
  const object = new T.Mesh(new T.CylinderGeometry(radius, radius, 1, 12), material);
  object.userData = {label, ownedGeometry: true, ownedMaterial: true};
  if (overlay) object.renderOrder = 5;
  host.add(object);
  return (a, b) => {
    const ab = b.clone().sub(a);
    const length = ab.length();
    object.visible = length > .0001;
    if (!object.visible) return;
    object.position.copy(a).lerp(b, .5);
    object.quaternion.setFromUnitVectors(up, ab.normalize());
    object.scale.y = length;
  };
}

function dot(host, color, label, radius = .012) {
  const material = new T.MeshStandardMaterial({color, roughness: .42, emissive: color, emissiveIntensity: .14});
  const object = new T.Mesh(new T.SphereGeometry(radius, 22, 14), material);
  object.userData = {label, ownedGeometry: true, ownedMaterial: true};
  host.add(object);
  return object;
}

export function footprintGuide(root) {
  const host = new T.Group();
  host.name = 'Variables espaciales de la marcha';
  root.add(host);
  const floor = .012;
  const heels = [v(.47, floor, -.63), v(.68, floor, -.10), v(.47, floor, .48)];
  const sides = ['Derecho', 'Izquierdo', 'Derecho'];
  for (const [i, heel] of heels.entries()) {
    const name = 'Huella ' + (i + 1) + ' · Pie ' + sides[i].toLowerCase();
    const footprint = new T.Mesh(new T.CircleGeometry(1, 32), new T.MeshBasicMaterial({
      color: i === 1 ? 0x83abe3 : 0x3cb9ab, side: T.DoubleSide,
    }));
    footprint.userData = {label: name, ownedGeometry: true, ownedMaterial: true};
    footprint.rotation.x = -Math.PI / 2;
    footprint.scale.set(.054, .125, 1);
    footprint.position.copy(heel).add(v(0, 0, .075));
    host.add(footprint);
    dot(host, 0xf3f6f6, 'Referencia de talón · ' + name, .017).position.copy(heel);
  }

  function measure(label, color, a, b) {
    const arrow = new T.Group();
    arrow.userData.label = label;
    host.add(arrow);
    const direction = b.clone().sub(a).normalize();
    const tick = v(-direction.z, 0, direction.x).multiplyScalar(.036);
    line(arrow, color, label, .008)(a, b);
    for (const end of [a, b]) {
      line(arrow, color, label, .007)(end.clone().sub(tick), end.clone().add(tick));
    }
  }

  const [first, next, repeat] = heels;
  const outside = .97;
  const inside = .25;
  const widthAt = .72;
  const y = floor + .01;
  const guide = 'Proyección del talón';
  const guideColor = 0x8d9fa7;
  const witness = (heel, target) => line(host, guideColor, guide, .002)(heel, target);
  for (const heel of [first, next]) witness(heel, v(outside, y, heel.z));
  for (const heel of [first, repeat]) witness(heel, v(inside, y, heel.z));
  for (const heel of [next, repeat]) witness(heel, v(heel.x, y, widthAt));
  measure('Longitud de paso · talones consecutivos de pies opuestos', gold,
    v(outside, y, first.z), v(outside, y, next.z));
  measure('Longitud de zancada · talones consecutivos del mismo pie', 0xb5a4ed,
    v(inside, y, first.z), v(inside, y, repeat.z));
  measure('Ancho de paso · separación mediolateral de talones', cyan,
    v(first.x, y, widthAt), v(next.x, y, widthAt));
}

export function spinalGuide(root, page) {
  const parts = root.children.slice();
  const discs = parts.filter(mesh => mesh.userData.role === 'disc')
    .sort((a, b) => Number(a.userData.label.split(' ').at(-1)) - Number(b.userData.label.split(' ').at(-1)));
  const curveDiscs = {cervical: discs.slice(0, 6), toracica: discs.slice(6, 18), lumbar: discs.slice(18)};
  const items = regions.map(([id, regex, color, name]) => {
    const bones = parts.filter(p => regex.test(p.userData.label || ''))
      .map(mesh => ({mesh, box: new T.Box3().setFromObject(mesh)}))
      .sort((a, b) => b.box.getCenter(v()).y - a.box.getCenter(v()).y);
    const guideDiscs = page === 60 ? curveDiscs[id] : null;
    const centers = guideDiscs?.length
      ? guideDiscs.map(mesh => new T.Box3().setFromObject(mesh).getCenter(v()))
      : bones.map(({box}) => box.getCenter(v()));
    if (guideDiscs?.length) for (const center of centers) center.z += .023;
    const links = centers.slice(1).map(() => line(root, color, name, .0021));
    const names = bones.map(({mesh}) => mesh.userData.label.replace(/([CTL]) (\d+)$/, '$1$2'));
    const samples = centers.map((_, i) => dot(root, color, guideDiscs?.length ? name : names[i], .0045));
    const highlight = bones.map(({mesh: bone}) => {
      const material = bone.material.clone();
      material.onBeforeCompile = bone.material.onBeforeCompile;
      material.customProgramCacheKey = bone.material.customProgramCacheKey;
      material.emissive.setHex(color);
      bone.material = material;
      bone.userData.ownedMaterial = true;
      return material;
    });
    const bounds = bones.reduce((box, bone) => box.union(bone.box), new T.Box3());
    const x = bounds.max.x + .009;
    for (const center of centers) center.x = x;
    if (id === 'sacra' && centers.length === 1) {
      centers[0] = v(x, bounds.max.y - .012, page === 60 ? bounds.max.z + .012 : bounds.getCenter(v()).z);
      centers.push(v(x, bounds.min.y + .006, bounds.min.z + .015));
      links.push(line(root, color, name, .0021));
      names.push('Extremo inferior del modelo sacro');
      samples.push(dot(root, color, names.at(-1), .0045));
    }
    return {id, name, color, centers, names, links, samples, highlight};
  });
  const levels = items.slice(0, 3).flatMap(item =>
    item.names.map(name => name.split(' ').at(-1)));
  const discByUpper = new Map();
  // This atlas has C2–C3 through L5–S1, with no C1–C2 disc.
  if (levels.length === 24 && discs.length === 23) {
    for (const [index, disc] of discs.entries()) {
      const above = levels[index + 1];
      const below = levels[index + 2] ?? 'S1';
      disc.userData.label = 'Disco intervertebral ' + above + '–' + below;
      discByUpper.set(above, disc.userData.label);
    }
  }
  const curvature = {
    cervical: 'Lordosis cervical · Convexidad anterior',
    toracica: 'Cifosis torácica · Convexidad posterior',
    lumbar: 'Lordosis lumbar · Convexidad anterior',
    sacra: 'Cifosis sacra · Convexidad posterior',
  };
  return (mode, phase) => {
    let current;
    for (const item of items) {
      const active = item.id === mode;
      const count = item.centers.length - 1;
      const progress = !active ? 0 : page === 60
        ? T.MathUtils.lerp(.08, 1, smooth(phase)) * count
        : Math.min(count, phase * (count + 1));
      const index = Math.min(count, Math.floor(phase * (count + 1)));
      if (active) current = item.names[index];
      for (const [i, material] of item.highlight.entries()) {
        material.emissiveIntensity = active ? (i === index ? .34 : .10) : 0;
        material.color.setHex(active ? item.color : 0xffffff);
      }
      for (const [index, point] of item.centers.entries()) {
        const sample = item.samples[index];
        sample.position.copy(point);
        sample.visible = active && (page === 85 || page === 60) && index <= progress + .02;
      }
      for (const [index, link] of item.links.entries()) {
        const a = item.centers[index];
        link(a, a.clone().lerp(item.centers[index + 1], T.MathUtils.clamp(progress - index, 0, 1)));
      }
    }
    const item = items.find(x => x.id === mode);
    if (page === 60) return curvature[mode];
    const disc = current && discByUpper.get(current.split(' ').at(-1));
    return disc ? current + ' · ' + disc : current ?? item?.name;
  };
}

function supportBase(root, page) {
  const host = new T.Group();
  root.add(host);
  const point = name => root.worldToLocal(root.getObjectByName(name).getWorldPosition(v()));
  const floor = .010;
  const footprints = ['r', 'l'].map(side => ({heel: 'foot_' + side, toe: 'ball_' + side}));
  const surface = new T.BufferGeometry();
  const positions = new T.BufferAttribute(new Float32Array(18 * 3), 3);
  surface.setAttribute('position', positions);
  const platform = new T.Mesh(surface, new T.MeshBasicMaterial({
    color: 0x47bcaa, transparent: true, opacity: .52, depthWrite: false,
    side: T.DoubleSide,
  }));
  platform.userData = {
    label: 'Base de sustentación · Contorno estimado de los apoyos', ownedGeometry: true, ownedMaterial: true,
  };
  host.add(platform);
  const border = Array.from({length: 8}, () => line(host, cyan, 'Límite de la base de sustentación', .004));
  const projection = line(host, gold, 'Proyección vertical del centro de masa', .004, true);
  const mass = dot(host, gold, 'Centro de masa estimado para la demostración', .025);
  mass.material.depthTest = false;
  mass.material.depthWrite = false;
  mass.renderOrder = 6;
  const projected = dot(host, cyan, 'Proyección del centro de masa', .017);

  const turn = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
  const halfHull = points => {
    const half = [];
    for (const point of points) {
      while (half.length > 1 && turn(half.at(-2), half.at(-1), point) <= 0) half.pop();
      half.push(point);
    }
    return half.slice(0, -1);
  };

  return (mode, phase) => {
    const corners = footprints.flatMap(({heel, toe}) => {
      const rear = point(heel);
      const front = point(toe);
      rear.y = front.y = floor;
      const forward = front.clone().sub(rear).normalize();
      const side = v(forward.z, 0, -forward.x);
      rear.addScaledVector(forward, -.045);
      front.addScaledVector(forward, .055);
      return [rear.clone().addScaledVector(side, .043), rear.addScaledVector(side, -.043),
        front.clone().addScaledVector(side, .059), front.addScaledVector(side, -.059)];
    });
    corners.sort((a, b) => a.x - b.x || a.z - b.z);
    const contour = halfHull(corners).concat(halfHull(corners.reverse()));
    let i = 0;
    for (const [index, a] of contour.entries()) {
      const b = contour[(index + 1) % contour.length];
      border[index](a, b);
      if (index < 1 || index === contour.length - 1) continue;
      for (const vertex of [contour[0], a, b]) positions.setXYZ(i++, vertex.x, vertex.y, vertex.z);
    }
    for (const edge of border.slice(contour.length)) edge(v(), v());
    surface.setDrawRange(0, i);
    positions.needsUpdate = true;
    surface.computeBoundingSphere();
    mass.position.copy(point('pelvis')).add(v(0, .095, .018));
    projected.position.set(mass.position.x, floor, mass.position.z);
    const visible = page === 43 || mode === 'altura';
    mass.visible = projected.visible = visible;
    const progress = page === 43 ? .08 + .92 * smooth(phase) : 1;
    projection(mass.position, visible ? mass.position.clone().lerp(projected.position, progress) : mass.position);
    if (page === 43) return 'Centro de masa estimado · Proyección vertical';
    return mode === 'base' ? 'Anchura de la base de sustentación' : 'Altura estimada del centro de masa';
  };
}

function balanceStrategy(root) {
  const point = name => root.worldToLocal(root.getObjectByName(name).getWorldPosition(v()));
  const pivot = dot(root, gold, 'Articulación de referencia de la estrategia', .020);
  pivot.material.depthTest = false;
  pivot.material.depthWrite = false;
  pivot.material.transparent = true;
  pivot.renderOrder = 6;
  const trunk = line(root, gold, 'Inclinación del tronco', .004, true);
  const legs = line(root, cyan, 'Inclinación de los segmentos inferiores', .004, true);
  return mode => {
    const ankle = point('foot_l');
    const hip = point('thigh_l');
    const shoulder = point('upperarm_l');
    hip.x = ankle.x = shoulder.x = Math.max(ankle.x, hip.x, shoulder.x) + .015;
    pivot.visible = mode !== 'paso';
    pivot.position.copy(mode === 'tobillo' ? ankle : hip);
    trunk(hip, pivot.visible ? shoulder : hip);
    legs(ankle, pivot.visible ? hip : ankle);
    return {
      tobillo: 'Tobillo · Inclina el cuerpo con ambos pies apoyados',
      cadera: 'Cadera · Tronco y miembros inferiores se inclinan en sentidos opuestos',
    }[mode];
  };
}

export function gaitGirdles(root) {
  const axes = [
    {joints: ['upperarm_r', 'upperarm_l'], draw: line(root, gold, 'Eje de los hombros', .009, true)},
    {joints: ['thigh_r', 'thigh_l'], draw: line(root, cyan, 'Eje de la pelvis', .009, true)},
  ];
  const describe = degrees => {
    const rounded = Math.round(degrees);
    return Math.abs(rounded) + '°' + (rounded === 0 ? '' : rounded > 0 ? ' izq. delante' : ' der. delante');
  };
  return visible => {
    const [shoulders, hips] = axes.map(({joints, draw}) => {
      const [right, left] = joints.map(name => root.worldToLocal(root.getObjectByName(name).getWorldPosition(v())));
      if (!visible) {
        draw(right, right);
        return 0;
      }
      const change = left.clone().sub(right);
      const bearing = T.MathUtils.radToDeg(Math.atan2(change.z, change.x));
      left.y = right.y = (left.y + right.y) / 2;
      draw(right, left);
      return bearing;
    });
    if (!visible) return undefined;
    const relative = T.MathUtils.euclideanModulo(shoulders - hips + 180, 360) - 180;
    return 'Hombros: ' + describe(shoulders) + ' · Pelvis: ' + describe(hips)
      + ' · Separación: ' + Math.round(Math.abs(relative)) + '°';
  };
}

function spinalMotion(root) {
  const point = name => root.worldToLocal(root.getObjectByName(name).getWorldPosition(v()));
  const shoulders = () => [point('upperarm_r'), point('upperarm_l')];
  const torsoCenter = () => {
    const [right, left] = shoulders();
    return right.lerp(left, .5);
  };
  const shoulderAxis = () => {
    const [right, left] = shoulders();
    return left.sub(right);
  };
  const pelvis = () => point('pelvis');
  const restingTorso = torsoCenter().sub(pelvis());
  const restingShoulders = shoulderAxis();
  const neutral = line(root, 0x82a5b6, 'Orientación en reposo', .004, true);
  const active = line(root, gold, 'Orientación actual del tronco', .005, true);
  const pivot = dot(root, cyan, 'Referencia de comparación', .015);
  pivot.material.depthTest = false;
  pivot.material.depthWrite = false;
  pivot.material.transparent = true;
  pivot.renderOrder = 6;

  return mode => {
    const rotation = mode === 'rotacion';
    const frontal = mode === 'lateral';
    const from = rotation ? torsoCenter() : pelvis();
    const reference = (rotation ? restingShoulders : restingTorso).clone();
    const moving = rotation ? shoulderAxis() : torsoCenter().sub(from);
    const normal = rotation ? 'y' : frontal ? 'z' : 'x';
    reference[normal] = moving[normal] = 0;
    if (rotation) {
      from.y += .055;
      neutral(from.clone().addScaledVector(reference, -.58), from.clone().addScaledVector(reference, .58));
      active(from.clone().addScaledVector(moving, -.58), from.clone().addScaledVector(moving, .58));
    } else {
      neutral(from, from.clone().add(reference));
      active(from, from.clone().add(moving));
    }
    pivot.position.copy(from);
    const plane = rotation ? 'Transversal' : frontal ? 'Frontal' : 'Sagital';
    const angle = Math.round(T.MathUtils.radToDeg(reference.angleTo(moving)));
    return plane + ' · Cambio de orientación del modelo: ' + angle + '°';
  };
}

function chainGuide(root) {
  const point = name => root.worldToLocal(root.getObjectByName(name).getWorldPosition(v()));
  const joints = [
    ['thigh_r', 'Referencia de cadera'],
    ['calf_r', 'Referencia de rodilla'],
    ['foot_r', 'Referencia de tobillo'],
  ].map(([bone, name]) => {
    const marker = dot(root, gold, name, .018);
    marker.material.depthTest = false;
    marker.material.depthWrite = false;
    marker.material.transparent = true;
    marker.renderOrder = 6;
    return {bone, marker};
  });
  const tibia = line(root, cyan, 'Orientación de la pierna', .004, true);
  const thigh = line(root, cyan, 'Orientación del muslo', .004, true);
  const floor = line(root, cyan, 'Superficie de apoyo', .004);
  return mode => {
    const closed = mode === 'cerrada';
    const points = joints.map(({bone}) => point(bone));
    const x = Math.min(...points.map(p => p.x)) - .02;
    for (const p of points) p.x = x;
    for (const [i, {marker}] of joints.entries()) {
      marker.visible = closed || i === 1;
      marker.position.copy(points[i]);
    }
    const [hip, knee, ankle] = points;
    tibia(knee, ankle);
    thigh(hip, closed ? knee : hip);
    const ground = v(x, .010, -.23);
    floor(ground, closed ? v(x, .010, .28) : ground);
  };
}

export function posturalGuide(root, page) {
  if (page === 43 || page === 50) return supportBase(root, page);
  if (page === 51) return balanceStrategy(root);
  if (page === 88) return spinalMotion(root);
  if (page === 72) return chainGuide(root);
  const host = new T.Group();
  root.add(host);
  const point = name => root.worldToLocal(root.getObjectByName(name).getWorldPosition(v()));
  const dots = ['Oreja', 'Acromion', 'Trocánter mayor', 'Referencia lateral de rodilla', 'Maléolo lateral']
    .map(label => dot(host, cyan, label, .015));
  const full = page === 47 || page === 54;
  const projection = line(host, full ? 0xffc66d : gold, 'Proyección vertical hacia el suelo', full ? .007 : .003, true);
  const offsets = full
    ? dots.map(marker => {
      marker.material.transparent = true;
      marker.material.depthTest = false;
      marker.material.depthWrite = false;
      marker.renderOrder = 6;
      return line(host, cyan, 'Separación respecto de la vertical · ' + marker.userData.label, .003, true);
    })
    : [];
  const backboard = new T.Group();
  host.add(backboard);
  for (let i = -5; i <= 5; i++) {
    line(backboard, 0x6c9ca9, 'Cuadrícula · Referencia visual', .0014)(v(i * .105, .02, -.22), v(i * .105, 1.75, -.22));
  }
  for (let i = 0; i <= 16; i++) {
    line(backboard, 0x6c9ca9, 'Cuadrícula · Referencia visual', .0014)(v(-.525, .02+i*.108, -.22), v(.525, .02+i*.108, -.22));
  }
  const station = new T.Group();
  const camera = new T.Group();
  host.add(station, camera);
  const shell = new T.MeshStandardMaterial({color: 0x526577, metalness: .20, roughness: .41});
  const camPart = (shape, position) => {
    const mesh = new T.Mesh(shape, shell);
    mesh.userData = {label: 'Cámara de fotogrametría · Esquema', ownedGeometry: true};
    mesh.position.copy(position);
    camera.add(mesh);
    return mesh;
  };
  const lens = v(.69, .94, .04);
  const target = v(.24, lens.y, lens.z);
  camPart(new T.BoxGeometry(.14, .095, .12), v(.79, lens.y, lens.z)).userData.ownedMaterial = true;
  camPart(new T.CylinderGeometry(.039, .048, .075, 24), v(.725, lens.y, lens.z)).rotation.z = Math.PI / 2;
  for (const [x, z] of [[.63, -.16], [.63, .24], [.99, .04]]) {
    line(camera, 0x8399aa, 'Trípode', .008)(v(.79, .90, .04), v(x, .01, z));
  }
  const optical = line(camera, cyan, 'Eje óptico horizontal', .003);
  const frameCorners = [[-.32, .08], [.40, .08], [.40, 1.80], [-.32, 1.80]]
    .map(([z, y]) => v(target.x, y, z));
  const rays = frameCorners.map(() => line(camera, 0x5d8e9c, 'Campo de visión · Esquema', .0018));
  const edges = frameCorners.map(() => line(camera, cyan, 'Plano de encuadre · Vista lateral', .0025));

  const topPoint = v(.24, 1.76, -.11);
  const bottomPoint = v(topPoint.x, .12, topPoint.z);
  const pole = v(.24, 1.76, -.36);
  line(station, 0x8399aa, 'Soporte de la plomada', .008)(v(pole.x, .02, pole.z), pole);
  line(station, 0x8399aa, 'Travesaño de la plomada', .008)(pole, topPoint);
  const bob = new T.Mesh(new T.ConeGeometry(.024, .072, 20),
    new T.MeshStandardMaterial({color: 0xefbf64, metalness: .18, roughness: .46}));
  bob.rotation.z = Math.PI;
  bob.userData = {label: 'Peso de la plomada', ownedGeometry: true, ownedMaterial: true};
  station.add(bob);
  const heights = dots.map(marker => line(backboard, gold, 'Altura de referencia · ' + marker.userData.label, .0025));

  const names = ['Oreja', 'Hombro', 'Trocánter mayor', 'Rodilla', 'Maléolo lateral'];
  return (mode, phase) => {
    const reference = [
      point('head').add(v(.097, -.075, -.022)), point('upperarm_l').add(v(.037, .025, .012)),
      point('thigh_l').add(v(.092, -.020, .014)), point('calf_l').add(v(.062, .001, .02)),
      point('foot_l').add(v(.049, -.011, .012)),
    ];
    const x = Math.max(...reference.map(p => p.x)) + .015;
    for (const p of reference) p.x = x;
    const index = Math.min(4, Math.floor(phase * 5));
    for (const [i, marker] of dots.entries()) {
      marker.position.copy(reference[i]);
      marker.visible = full ? i <= index : mode === 'foto' && i <= index;
      marker.scale.setScalar(i === index ? 1.35 : .78);
    }
    const ankle = reference.at(-1);
    const plumbZ = ankle.z + .022;
    for (const [i, link] of offsets.entries()) {
      const mark = reference[i];
      link(mark, i <= index ? v(x, mark.y, plumbZ) : mark);
    }
    backboard.visible = mode === 'cuadricula';
    camera.visible = mode === 'foto';
    station.visible = mode === 'plomada';
    const top = full ? v(x, reference[0].y + .13, plumbZ) : topPoint;
    const bottom = full ? v(x, .01, plumbZ) : bottomPoint;
    const progress = full ? 1 : station.visible ? smooth(phase) * .92 + .08 : 0;
    const threadEnd = top.clone().lerp(bottom, progress);
    projection(top, threadEnd);
    bob.position.copy(threadEnd).add(v(0, -.036, 0));
    optical(lens, lens.clone().lerp(target, smooth(phase)));
    for (const [i, corner] of frameCorners.entries()) {
      rays[i](lens, lens.clone().lerp(corner, smooth(phase)));
      edges[i](corner, phase > .78 ? frameCorners[(i + 1) % frameCorners.length] : corner);
    }
    for (const [i, marker] of heights.entries()) {
      const start = v(.24, reference[i].y, -.214);
      marker(start, i <= index ? v(.51, reference[i].y, -.214) : start);
    }
    if (full) return names[index] + ' · Referencia superficial aproximada';
    return {plomada:'Proyección de la vertical', cuadricula:'Cuadrícula para comparar alturas', foto:'Encuadre y eje óptico'}[mode];
  };
}
