import * as T from 'three';

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x,y,z);

function covering(bone, limits, label) {
  const {position, normal} = bone.geometry.attributes;
  const index = bone.geometry.index;
  const visible = [];
  const surfaceNormals = [];
  for (let i=0;i<(index?.count ?? position.count);i+=3) {
    const corners = [i, i+1, i+2].map(n => index ? index.getX(n) : n);
    const averageX = corners.reduce((sum, n) => sum + position.getX(n), 0)/3;
    const averageY = corners.reduce((sum, n) => sum + position.getY(n), 0)/3;
    const averageZ = corners.reduce((sum, n) => sum + position.getZ(n), 0)/3;
    const averageNormalY = corners.reduce((sum, n) => sum + normal.getY(n), 0)/3;
    const averageNormalZ = corners.reduce((sum, n) => sum + normal.getZ(n), 0)/3;
    if (!limits(averageX, averageY, averageZ, averageNormalY, averageNormalZ)) continue;
    for (const n of corners) {
      for (const [axis, getter] of ['getX','getY','getZ'].entries()) {
        const direction = normal[getter](n);
        visible.push(position[getter](n) + .0026 * direction);
        surfaceNormals.push(direction);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(visible,3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(surfaceNormals, 3));
  const layer = new T.Mesh(geometry,new T.MeshStandardMaterial({
    color: 0x79bab6, roughness:.43, metalness:0, side:T.DoubleSide,
  }));
  layer.userData = {label, ownedGeometry:true, ownedMaterial:true};
  return layer;
}

function boneContact(bone, estimate) {
  const {position} = bone.geometry.attributes;
  const index = bone.geometry.index;
  const triangle = new T.Triangle();
  const closest = new T.Vector3();
  const contact = new T.Vector3();
  let best = Infinity;
  const vertex = i => index ? index.getX(i) : i;
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    triangle.a.fromBufferAttribute(position, vertex(i));
    triangle.b.fromBufferAttribute(position, vertex(i + 1));
    triangle.c.fromBufferAttribute(position, vertex(i + 2));
    triangle.closestPointToPoint(estimate, closest);
    const distance = closest.distanceToSquared(estimate);
    if (distance < best) {
      contact.copy(closest);
      best = distance;
    }
  }
  return contact;
}

function medialLigament(femur, tibia, tibialTop) {
  // Estimates in the neutral pose of this atlas. The superficial component
  // reaches the medial tibial shaft distal to the joint.
  const proximal = boneContact(femur, v(-.051, .425, .092));
  const distal = boneContact(tibia, v(-.058, tibialTop - .060, .072));
  const aboveJoint = proximal.clone().lerp(distal, .38).add(v(.029, 0, .002));
  const belowJoint = proximal.clone().lerp(distal, .68).add(v(.025, 0, 0));
  const path = new T.CatmullRomCurve3([proximal, aboveJoint, belowJoint, distal]);
  const band = new T.Mesh(
    new T.TubeGeometry(path, 24, .0048, 12, false),
    new T.MeshStandardMaterial({color: 0xba8351, roughness: .58}),
  );
  band.userData = {label: 'Ligamento colateral medial superficial · Esquema de inserciones',
    ownedGeometry: true, ownedMaterial: true};
  return band;
}

function meniscus(tibia, side, midline, plateauHeight) {
  // Use the superior atlas surface for the bed of the wedge. The footprint
  // is a teaching reconstruction, with both horns facing the intercondylar area.
  const medial = side > 0;
  const centerX = midline + side * .017;
  const centerZ = medial ? .083 : .082;
  const gap = medial ? .86 : .50;
  const ray = new T.Raycaster(v(), v(0, -1, 0));
  const vertices = [];
  const indices = [];
  const divisions = 40;
  const floor = (x, z) => {
    ray.ray.origin.set(x, plateauHeight + .020, z);
    return ray.intersectObject(tibia, false)[0]?.point.y ?? plateauHeight - .012;
  };
  tibia.updateWorldMatrix(true, false);
  for (let i = 0; i <= divisions; i++) {
    const t = i / divisions;
    const angle = gap + t * (2 * Math.PI - 2 * gap);
    const outward = -side * Math.cos(angle);
    const sagittal = Math.sin(angle);
    const width = .004 + (.004 + (sagittal < 0 && medial ? .003 : 0)) * Math.sin(Math.PI * t);
    const outerX = centerX + outward * (medial ? .012 : .011);
    const outerZ = centerZ + sagittal * (medial ? .020 : .018);
    const innerX = outerX - width * outward;
    const innerZ = outerZ - width * sagittal;
    const base = floor(outerX, outerZ) + .001;
    const height = .0015 + .0045 * Math.sin(Math.PI * t);
    vertices.push(outerX, base, outerZ, outerX, base + height, outerZ,
      innerX, floor(innerX, innerZ) + .0014, innerZ);
    if (i === 0) continue;
    for (let edge = 0; edge < 3; edge++) {
      const a = 3 * (i - 1) + edge;
      const b = 3 * (i - 1) + (edge + 1) % 3;
      indices.push(a, b, a + 3, b, b + 3, a + 3);
    }
  }
  indices.push(0, 2, 1, divisions * 3, divisions * 3 + 1, divisions * 3 + 2);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({
    color: medial ? 0x39988d : 0x7870b7, roughness: .68, side: T.DoubleSide,
  }));
  mesh.userData = {label: 'Menisco ' + (medial ? 'medial' : 'lateral') + ' · Reconstrucción didáctica',
    ownedGeometry: true, ownedMaterial: true};
  return mesh;
}

export function tissueDemo(root) {
  const bones = root.children.filter(n => n.isMesh && n.userData.tissue === 'support');
  const muscles = root.children.filter(n => n.isMesh && n.userData.tissue === 'soft' && n.userData.role !== 'tendon');
  const tendon = root.children.find(n => n.userData.role === 'tendon');
  const femur = bones.find(n => n.userData.label.startsWith('Fémur'));
  const tibia = bones.find(n => n.userData.label.startsWith('Tibia'));
  const patella = bones.find(n => n.userData.label.startsWith('Patela'));
  const low = new T.Box3().setFromObject(femur).min.y;
  const tibialBounds = new T.Box3().setFromObject(tibia);
  const high = tibialBounds.max.y;
  // Right limb in the source atlas. Larger X is its medial side. Leave the
  // central intercondylar region outside these tibiofemoral patches.
  const midline = (tibialBounds.min.x + tibialBounds.max.x) / 2;
  const cartilage = [-1, 1].flatMap(side => {
    const region = side > 0 ? 'medial' : 'lateral';
    const inCompartment = x => side * (x - midline) > .0045;
    return [
      covering(femur, (x, y, _z, ny) => inCompartment(x) && y < low + .028 && ny < -.10,
        'Cartílago del cóndilo femoral ' + region + ' · Esquema'),
      covering(tibia, (x, y, _z, ny) => inCompartment(x) && y > high - .016 && ny > .55,
        'Cartílago de la meseta tibial ' + region + ' · Esquema'),
    ];
  });
  patella.geometry.computeBoundingBox();
  const patellarBounds = patella.geometry.boundingBox;
  const center = patellarBounds.getCenter(v());
  const trochlea = covering(femur, (x, y, z, _ny, nz) =>
    Math.abs(x - center.x) < .024 && y > low + .014 && y < patellarBounds.max.y + .024
      && z > patellarBounds.min.z - .012 && nz > .38,
    'Cartílago de la tróclea femoral · Esquema');
  const facet = covering(patella, (_x, y, _z, _ny, nz) =>
    y > patellarBounds.min.y + .008 && nz < -.38,
    'Cartílago de la cara articular posterior de la patela · Esquema');
  for (const surface of [trochlea, facet]) surface.material.color.setHex(0x458f8a);
  patella.add(facet);
  const restingPosition = patella.position.clone();
  const restingRotation = patella.quaternion.clone();
  const turned = restingRotation.clone().multiply(new T.Quaternion().setFromAxisAngle(v(0, 1), -2.44));
  const separated = restingPosition.clone().add(v(0, .052, .095))
    .add(center.clone().applyQuaternion(restingRotation)).sub(center.clone().applyQuaternion(turned));
  const ligament = medialLigament(femur, tibia, high);
  const menisci = [meniscus(tibia, 1, midline, high), meniscus(tibia, -1, midline, high)];
  root.add(...cartilage, trochlea, ligament, ...menisci);
  let activeMode;
  for (const part of [...bones,...muscles,tendon].filter(Boolean)) {
    const source=part.material;
    const mat=source.clone();
    mat.onBeforeCompile=source.onBeforeCompile;
    mat.customProgramCacheKey=source.customProgramCacheKey;
    part.material=mat;
    part.userData.ownedMaterial=true;
  }
  return (mode,phase) => {
    if (mode !== activeMode) {
      activeMode = mode;
      cartilage.forEach(p => {p.visible=mode==='cartilago';});
      for (const part of menisci) part.visible = mode === 'meniscos';
      const patellofemoral = mode === 'femoropatelar';
      trochlea.visible = facet.visible = patellofemoral;
      patella.position.copy(patellofemoral ? separated : restingPosition);
      patella.quaternion.copy(patellofemoral ? turned : restingRotation);
      ligament.visible=mode==='ligamento';
      if (tendon) tendon.visible=mode==='tendon';
    }
    const pulse=.5-.5*Math.cos(phase*Math.PI*2);
    for(const bone of bones){
      bone.visible = mode !== 'meniscos' || bone === tibia;
      bone.material.emissive.setHex(mode==='hueso'?0x936b38:0x000000);
      bone.material.emissiveIntensity = .17*pulse;
      const shade = mode==='musculo' ? .74 : 1;
      bone.material.color.setScalar(shade);
    }
    for(const muscle of muscles){
      muscle.visible=mode==='musculo';
      muscle.material.emissive.setHex(0x8b3122);
      muscle.material.emissiveIntensity=.16*pulse;
    }
    const target = {
      cartilago: cartilage, femoropatelar: [trochlea, facet], ligamento: [ligament], tendon: tendon ? [tendon] : [],
    }[mode];
    if (target) {
      for (const item of target) {
        item.material.emissive.setHex(mode === 'femoropatelar' ? 0x28635e : 0x70ad98);
        item.material.emissiveIntensity=.14+.27*pulse;
      }
    }
    return ({
      hueso:'Fémur, tibia, fíbula y patela',
      musculo:'Músculos de cadera, muslo, pierna y pie',
      cartilago:'Cartílago tibiofemoral · Compartimentos medial y lateral',
      meniscos: 'Vista de la meseta tibial · Medial en C · Lateral más circular',
      femoropatelar: 'Vista separada · Tróclea femoral y cara posterior de la patela',
      ligamento:'Ligamento · Unión entre huesos',
      tendon:'Tendón calcáneo · Inserción en el calcáneo',
    })[mode];
  };
}
