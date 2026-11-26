import * as T from 'three';

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x,y,z);

function covering(bone, limits, label) {
  const {position, normal} = bone.geometry.attributes;
  const index = bone.geometry.index;
  const visible = [];
  for (let i=0;i<(index?.count ?? position.count);i+=3) {
    const corners = [i, i+1, i+2].map(n => index ? index.getX(n) : n);
    const averageY = corners.reduce((sum, n) => sum + position.getY(n), 0)/3;
    const averageNormal = corners.reduce((sum, n) => sum + normal.getY(n), 0)/3;
    if (!limits(averageY, averageNormal)) continue;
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

export function tissueDemo(root) {
  const bones = root.children.filter(n => n.isMesh && n.userData.tissue === 'support');
  const muscles = root.children.filter(n => n.isMesh && n.userData.tissue === 'soft' && n.userData.role !== 'tendon');
  const tendon = root.children.find(n => n.userData.role === 'tendon');
  const femur = bones.find(n => n.userData.label.startsWith('Fémur'));
  const tibia = bones.find(n => n.userData.label.startsWith('Tibia'));
  const low = new T.Box3().setFromObject(femur).min.y;
  const high = new T.Box3().setFromObject(tibia).max.y;
  const cartilage = [
    covering(femur, (y,ny) => y < low + .028 && ny < .18, 'Cartílago femoral · Demostración esquemática'),
    covering(tibia, (y,ny) => y > high - .012 && ny > .32, 'Cartílago tibial · Demostración esquemática'),
  ];
  const ligament = new T.Mesh(
    new T.TubeGeometry(new T.CatmullRomCurve3([v(-.059,.424,.091), v(-.057,.388,.093),
      v(-.062,.360,.081), v(-.067,.324,.079)]),32,.0057,14,false),
    new T.MeshStandardMaterial({color:0xe3bd86, roughness:.54}),
  );
  ligament.userData = {label:'Ligamento colateral medial · Representación esquemática',ownedGeometry:true,ownedMaterial:true};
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
      cartilago:'Cartílago articular · Superficies de contacto',
      ligamento:'Ligamento · Unión entre huesos',
      tendon:'Tendón calcáneo · Inserción en el calcáneo',
    })[mode];
  };
}
