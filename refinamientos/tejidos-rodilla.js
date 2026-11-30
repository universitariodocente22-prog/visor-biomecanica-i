import * as T from 'three';

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x,y,z);

function covering(bone, limits, label) {
  const {position, normal} = bone.geometry.attributes;
  const index = bone.geometry.index;
  const visible = [];
  for (let i=0;i<(index?.count ?? position.count);i+=3) {
    const corners = [i, i+1, i+2].map(n => index ? index.getX(n) : n);
    const averageX = corners.reduce((sum, n) => sum + position.getX(n), 0)/3;
    const averageY = corners.reduce((sum, n) => sum + position.getY(n), 0)/3;
    const averageNormal = corners.reduce((sum, n) => sum + normal.getY(n), 0)/3;
    if (!limits(averageX, averageY, averageNormal)) continue;
    for (const n of corners) {
      for (const [axis, getter] of ['getX','getY','getZ'].entries()) {
        visible.push(position[getter](n) + .0026*normal[getter](n));
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(visible,3));
  geometry.computeVertexNormals();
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

export function tissueDemo(root) {
  const bones = root.children.filter(n => n.isMesh && n.userData.tissue === 'support');
  const muscles = root.children.filter(n => n.isMesh && n.userData.tissue === 'soft' && n.userData.role !== 'tendon');
  const tendon = root.children.find(n => n.userData.role === 'tendon');
  const femur = bones.find(n => n.userData.label.startsWith('Fémur'));
  const tibia = bones.find(n => n.userData.label.startsWith('Tibia'));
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
      covering(femur, (x, y, ny) => inCompartment(x) && y < low + .028 && ny < -.10,
        'Cartílago del cóndilo femoral ' + region + ' · Esquema'),
      covering(tibia, (x, y, ny) => inCompartment(x) && y > high - .016 && ny > .55,
        'Cartílago de la meseta tibial ' + region + ' · Esquema'),
    ];
  });
  const ligament = medialLigament(femur, tibia, high);
  root.add(...cartilage,ligament);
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
    const insets = ['cartilago','ligamento','tendon'];
    const focus = insets.includes(mode);
    if (mode !== activeMode) {
      activeMode = mode;
      cartilage.forEach(p => {p.visible=mode==='cartilago';});
      ligament.visible=mode==='ligamento';
      if (tendon) tendon.visible=mode==='tendon';
    }
    const pulse=.5-.5*Math.cos(phase*Math.PI*2);
    for(const bone of bones){
      bone.visible = true;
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
    const target=mode==='cartilago'?cartilage:mode==='ligamento'?[ligament]:[tendon].filter(Boolean);
    if(focus){
      for(const item of target){
        item.material.emissive.setHex(0x70ad98);
        item.material.emissiveIntensity=.14+.27*pulse;
      }
    }
    return ({
      hueso:'Fémur, tibia, fíbula y patela',
      musculo:'Músculos de cadera, muslo, pierna y pie',
      cartilago:'Cartílago tibiofemoral · Compartimentos medial y lateral',
      ligamento:'Ligamento · Unión entre huesos',
      tendon:'Tendón calcáneo · Inserción en el calcáneo',
    })[mode];
  };
}
