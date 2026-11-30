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
  const material = new T.MeshBasicMaterial({color, depthTest: !overlay, depthWrite: !overlay});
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
  const parts = root.children;
  const items = regions.map(([id, regex, color, name]) => {
    const bones = parts.filter(p => regex.test(p.userData.label || ''));
    const centers = bones.map(p => new T.Box3().setFromObject(p).getCenter(v()))
      .sort((a,b) => b.y - a.y);
    const links = centers.slice(1).map(() => line(root, color, name, .0021));
    const samples = centers.map(() => dot(root, color, name, .0045));
    const highlight = bones.map(bone => {
      const material = bone.material.clone();
      material.onBeforeCompile = bone.material.onBeforeCompile;
      material.customProgramCacheKey = bone.material.customProgramCacheKey;
      material.emissive.setHex(color);
      bone.material = material;
      bone.userData.ownedMaterial = true;
      return material;
    });
    const bounds = bones.reduce((box, bone) => box.union(new T.Box3().setFromObject(bone)), new T.Box3());
    const x = bounds.max.x + .009;
    for (const center of centers) center.x = x;
    if (id === 'sacra' && centers.length === 1) {
      centers[0] = v(x, bounds.max.y - .012, bounds.min.z + .012);
      centers.push(v(x, bounds.min.y + .006, bounds.max.z - .015));
      links.push(line(root, color, name, .0021));
      samples.push(dot(root, color, name, .0045));
    }
    return {id, name, color, centers, links, samples, highlight};
  });
  const curvature = {
    cervical: 'Lordosis cervical · Convexidad anterior',
    toracica: 'Cifosis torácica · Convexidad posterior',
    lumbar: 'Lordosis lumbar · Convexidad anterior',
    sacra: 'Cifosis sacra · Convexidad posterior',
  };
  return (mode, phase) => {
    for (const item of items) {
      const active = item.id === mode;
      const count = item.centers.length - 1;
      const progress = active ? T.MathUtils.lerp(.08, 1, smooth(phase)) * count : 0;
      for (const material of item.highlight) {
        material.emissiveIntensity = active ? .10 + .18 * smooth(phase) : 0;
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
    return page === 60 ? curvature[mode] : item?.name;
  };
}

export function posturalGuide(root, page) {
  const host = new T.Group();
  root.add(host);
  const point = name => root.worldToLocal(root.getObjectByName(name).getWorldPosition(v()));
  const dots = ['Oreja', 'Acromion', 'Trocánter mayor', 'Referencia lateral de rodilla', 'Maléolo lateral']
    .map(label => dot(host, cyan, label, .015));
  const projection = line(host, gold, 'Proyección vertical hacia el suelo', .003, true);
  const contour = dots.slice(1).map(() => line(host, cyan, 'Relación entre referencias de perfil'));
  const com = dot(host, gold, 'Centro de masa estimado para la demostración', .027);
  const projected = dot(host, cyan, 'Proyección del centro de masa', .022);
  com.material.depthTest = false;
  com.material.depthWrite = false;
  com.renderOrder = 6;
  const base = new T.Mesh(new T.BoxGeometry(.47, .005, .43), new T.MeshStandardMaterial({
    color: 0x3f9a8f, transparent: true, opacity: .52, depthWrite: false, roughness: .73,
  }));
  base.userData = {label: 'Base de sustentación', ownedGeometry: true, ownedMaterial: true};
  host.add(base);
  const backboard = new T.Group();
  host.add(backboard);
  for (let i = -5; i <= 5; i++) {
    line(backboard, 0x6c9ca9, 'Cuadrícula · Referencia visual', .0014)(v(i * .105, .02, -.22), v(i * .105, 1.75, -.22));
  }
  for (let i = 0; i <= 16; i++) {
    line(backboard, 0x6c9ca9, 'Cuadrícula · Referencia visual', .0014)(v(-.525, .02+i*.108, -.22), v(.525, .02+i*.108, -.22));
  }
  const camera = new T.Group();
  host.add(camera);
  const shell = new T.MeshStandardMaterial({color: 0x222d38, metalness: .20, roughness: .41});
  const camPart = (shape, position, material = shell) => {
    const mesh = new T.Mesh(shape, material);
    mesh.userData = {label: 'Cámara de fotogrametría · Esquema', ownedGeometry: true, ownedMaterial: true};
    mesh.position.copy(position);
    camera.add(mesh);
    return mesh;
  };
  camPart(new T.BoxGeometry(.14, .09, .10), v(.50, 1.10, .09));
  camPart(new T.CylinderGeometry(.035, .043, .065, 24), v(.41, 1.10, .09)).rotation.z = Math.PI / 2;
  for (const x of [.37, .59]) line(camera, 0x788895, 'Trípode', .007)(v(.50, 1.09, .09), v(x, .01, .14));
  const axis = line(camera, cyan, 'Eje óptico · Representación', .003);
  const names = ['Oreja', 'Hombro', 'Trocánter mayor', 'Rodilla', 'Maléolo lateral'];
  return (mode, phase) => {
    const pelvis = point('pelvis');
    const reference = [
      point('head').add(v(.097, .043, -.022)), point('upperarm_l').add(v(.037, .025, .012)),
      point('thigh_l').add(v(.092, -.020, .014)), point('calf_l').add(v(.062, .001, .02)),
      point('foot_l').add(v(.049, -.011, .012)),
    ];
    const x = Math.max(...reference.map(p => p.x)) + .015;
    for (const p of reference) p.x = x;
    const index = Math.min(4, Math.floor(phase * 5));
    const full = page === 47 || page === 54;
    for (const [i, marker] of dots.entries()) {
      marker.position.copy(reference[i]);
      marker.visible = full ? i <= index : mode === 'foto' && i <= index;
      marker.scale.setScalar(i === index ? 1.35 : .78);
    }
    for (const [i, link] of contour.entries()) link(reference[i], full && i < index ? reference[i+1] : reference[i]);
    base.visible = page === 43;
    backboard.visible = mode === 'cuadricula';
    camera.visible = mode === 'foto';
    com.visible = base.visible;
    projected.visible = base.visible;
    com.position.copy(pelvis).add(v(0, .095, .018));
    projected.position.set(com.position.x, .012, com.position.z);
    const plumb = mode === 'plomada';
    const top = plumb ? v(.35, 1.73, .04) : com.position;
    const bottom = plumb ? v(.35, .028, .04) : projected.position;
    projection(top, plumb || page === 43 ? top.clone().lerp(bottom, smooth(phase) * .92 + .08) : top);
    const lens = v(.375, 1.10, .09);
    axis(lens, lens.clone().lerp(v(.01, 1.10, .09), smooth(phase)));
    if (full) return names[index] + ' · Referencia superficial aproximada';
    if (page === 43) return 'Centro de masa y proyección · Modelo ilustrativo';
    return {plomada:'Proyección de la vertical', cuadricula:'Cuadrícula para comparar alturas', foto:'Encuadre y eje óptico'}[mode];
  };
}
