import * as T from 'three';

const jointPoint = new T.Vector3();

function meanSection(mesh, axis, value, width) {
  const section = new T.Vector3();
  const {position} = mesh.geometry.attributes;
  let count = 0;
  for (let i = 0; i < position.count; i++) {
    jointPoint.fromBufferAttribute(position, i);
    if (Math.abs(jointPoint.getComponent(axis) - value) > width) continue;
    section.add(jointPoint);
    count++;
  }
  return count ? section.divideScalar(count) : new T.Box3().setFromObject(mesh, true).getCenter(section);
}

export function costalHead(mesh, side) {
  const {position} = mesh.geometry.attributes;
  const bounds = new T.Box3().setFromBufferAttribute(position);
  // Sample the posteromedial rib head; the source atlas has no faceted joint axes.
  const medial = side > 0 ? bounds.min.x : -bounds.max.x;
  const head = new T.Vector3();
  let count = 0;
  for (let i = 0; i < position.count; i++) {
    jointPoint.fromBufferAttribute(position, i);
    if (jointPoint.x * side > medial + .004 || jointPoint.z > bounds.min.z + .045) continue;
    head.add(jointPoint);
    count++;
  }
  return count ? head.divideScalar(count) : bounds.getCenter(head);
}

function transverseContact(rib, vertebra) {
  const {side, pivot, mesh} = rib;
  const medial = pivot.x * side;
  const vertices = [];
  const surface = vertebra.geometry.attributes.position;
  for (let i = 0; i < surface.count; i++) {
    jointPoint.fromBufferAttribute(surface, i);
    if (jointPoint.x * side <= medial + .007 || jointPoint.z >= pivot.z - .009
      || Math.abs(jointPoint.y - pivot.y) >= .024) continue;
    vertices.push(jointPoint.clone());
  }
  let closest = Infinity;
  const position = mesh.geometry.attributes.position;
  const point = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    jointPoint.fromBufferAttribute(position, i);
    const x = jointPoint.x * side;
    if (x < medial + .008 || x >= medial + .044 || jointPoint.z >= pivot.z - .004
      || Math.abs(jointPoint.y - pivot.y) >= .020) continue;
    for (const vertex of vertices) {
      const gap = jointPoint.distanceToSquared(vertex);
      if (gap >= closest) continue;
      closest = gap;
      point.copy(jointPoint);
    }
  }
  // The two assets share atlas coordinates. A gap above the tolerance can
  // indicate that the candidate is outside the transverse process.
  return closest < .003 ** 2 ? point : null;
}

export function costalJointGuide(root, ribs, vertebrae) {
  const guide = new T.Group();
  guide.visible = false;
  root.add(guide);
  const headColor = 0xe2ae68;
  const transverseColor = 0x65d9ce;
  function marker(label, position, geometry, color) {
    const dot = new T.Mesh(geometry, new T.MeshBasicMaterial({
      color, toneMapped: false, transparent: true, depthTest: false, depthWrite: false,
    }));
    dot.userData = {label, ownedGeometry: true, ownedMaterial: true, tissue: 'support', overlayLabel: true};
    dot.renderOrder = 11;
    dot.position.copy(position);
    guide.add(dot);
    return dot;
  }
  const moving = [];
  for (const rib of ribs) {
    const {level, side, pivot, matrix} = rib;
    const prefix = 'Costilla ' + level + (side > 0 ? ' izquierda' : ' derecha');
    marker(prefix + ' · Cabeza costal (referencia costovertebral)', pivot,
      new T.SphereGeometry(.0026, 12, 8), headColor);
    if (level > 10) continue;
    const vertebra = vertebrae.get(level);
    const point = vertebra && transverseContact(rib, vertebra);
    if (!point) continue;
    const dot = marker(prefix + ' · Tubérculo costal junto a T' + level, point,
      new T.BoxGeometry(.0042, .0042, .0042), transverseColor);
    moving.push({point, matrix, dot});
  }
  return visible => {
    guide.visible = visible;
    if (!visible) return;
    for (const {point, matrix, dot} of moving) dot.position.copy(point).applyMatrix4(matrix);
  };
}

export function appendCostalMargin(root, ribs, cartilages) {
  for (const side of [-1, 1]) {
    let parent = cartilages.find(cartilage => cartilage.side === side && cartilage.level === 7);
    if (!parent) continue;
    const bounds = new T.Box3().setFromObject(parent.mesh, true);
    // The teaching model depicts the conventional costal margin (8→7, 9→8, 10→9).
    let join = meanSection(parent.mesh, 0, T.MathUtils.lerp(bounds.min.x, bounds.max.x, side > 0 ? .44 : .56), .004);
    let parentWeight = parent.weight(join);
    for (const level of [8, 9, 10]) {
      const rib = ribs.find(rib => rib.side === side && rib.level === level);
      if (!rib) break;
      const bounds = new T.Box3().setFromObject(rib.mesh, true);
      const tip = meanSection(rib.mesh, 2, bounds.max.z - .0015, .0025);
      const curve = new T.QuadraticBezierCurve3(tip,
        tip.clone().lerp(join, .52).add(new T.Vector3(.003 * side, -.004, .007)), join);
      const geometry = new T.TubeGeometry(curve, 16, .0046 - .0003 * (level - 8), 8, false);
      const tint = new T.Color(0x89a89e).convertSRGBToLinear();
      const material = new T.MeshStandardMaterial({color: tint, roughness: .39});
      const mesh = new T.Mesh(geometry, material);
      mesh.userData = {
        label: 'Cartílago costal ' + level + (side > 0 ? ' izquierdo (reconstrucción)' : ' derecho (reconstrucción)'),
        role: 'cartilage', tissue: 'support', side, level, ownedGeometry: true, ownedMaterial: true,
      };
      root.add(mesh);
      const entry = {side, level, mesh, rib, parent, parentWeight,
        weight: (_, i) => 1 - geometry.attributes.uv.getX(i)};
      cartilages.push(entry);
      parent = entry;
      join = curve.getPointAt(.75);
      parentWeight = .25;
    }
  }
}
