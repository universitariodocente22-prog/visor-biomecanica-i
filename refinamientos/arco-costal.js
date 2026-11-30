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
