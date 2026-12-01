import * as T from 'three';
import { createMotion } from './movimiento.js?v=referencias-gonio-1';

const cyan = 0x63d4c2;
const gold = 0xf5b768;
const mat = (color, roughness = .57, metalness = 0) =>
  new T.MeshStandardMaterial({color, roughness, metalness});
const metal = mat(0x8a9aae, .34, .61);
const polymer = mat(0x203a4d, .48);
const dark = mat(0x131d26, .59);
const light = mat(0xcbd6d8, .44);
const emissive = color => new T.MeshBasicMaterial({color});
const aqua = emissive(cyan);
const amber = emissive(gold);

function anatomicalReference(host, source, names, maxSpan, position, orientation) {
  const reference = new T.Group();
  source.traverse(part => {
    if (part.isMesh && names.test(part.userData.label ?? '')) reference.add(part.clone());
  });
  const bounds = new T.Box3().setFromObject(reference);
  const size = bounds.getSize(new T.Vector3());
  const span = Math.max(size.x,size.y,size.z);
  if (!span) return reference;
  const center = bounds.getCenter(new T.Vector3()).negate();
  for (const part of reference.children) part.position.add(center);
  reference.scale.setScalar(maxSpan / span);
  reference.position.set(...position);
  reference.rotation.set(...orientation);
  host.add(reference);
  return reference;
}

function mesh(host, geometry, material, x, y, z, label) {
  const part = new T.Mesh(geometry, material);
  part.position.set(x, y, z);
  part.userData = {ownedGeometry: true, label};
  host.add(part);
  return part;
}
const box = (h,w,d,z,m,x,y,depth,label) => mesh(h,new T.BoxGeometry(w,d,z),m,x,y,depth,label);
const disk = (h,r,d,m,x,y,z,label) => {
  const part = mesh(h,new T.CylinderGeometry(r,r,d,36),m,x,y,z,label);
  part.rotation.x = Math.PI / 2;
  return part;
};
const tube = (h, r, points, m, label) => mesh(h,new T.TubeGeometry(
  new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))),30,r,10,false),m,0,0,0,label);

function geometry(model, name, build) {
  const group = new T.Group();
  group.userData.label = name;
  model.add(group);
  const apply = build(group);
  return {group, apply};
}

function analogGauge(g) {
  disk(g,.29,.05,metal,0,0,0,'Escala del goniómetro');
  disk(g,.259,.024,light,0,0,.035,'Escala del goniómetro');
  for (let i = 0; i < 36; i++) {
    const a = i * Math.PI / 18;
    const r = i % 3 ? .226 : .210;
    const mark = box(g,.008,i % 3 ? .027 : .056,.010,dark,Math.sin(a)*r,Math.cos(a)*r,.052);
    mark.rotation.z = -a;
  }
  box(g,.079,.57,.029,polymer,0,-.29,.081,'Brazo fijo');
  const pointer = new T.Group();
  g.add(pointer);
  box(pointer,.062,.68,.029,metal,0,-.34,.10,'Brazo móvil');
  box(pointer,.018,.25,.011,aqua,0,-.24,.122,'Referencia móvil');
  disk(g,.053,.050,polymer,0,0,.142,'Eje del goniómetro');
  return t => {
    const flexion = t * Math.PI / 2;
    pointer.rotation.z = flexion;
    return 'Lectura de ejemplo · ' + Math.round(T.MathUtils.radToDeg(flexion)) + '°';
  };
}

function appliedGauge(host, source) {
  const limb = new T.Group();
  for (const node of source.children) limb.add(node.clone());
  const bounds = new T.Box3().setFromObject(limb, true);
  const center = bounds.getCenter(new T.Vector3());
  const scale = 1.05 / (bounds.max.y - bounds.min.y);
  const apply = createMotion(limb, {file: 'mmss', page: 39});
  limb.position.copy(center).multiplyScalar(-scale);
  limb.scale.setScalar(scale);
  host.add(limb);
  return (_, phase) => apply('flexion-codo', phase);
}

function dynamometer(g) {
  box(g,.48,.57,.19,polymer,0,-.10,0,'Cuerpo del dinamómetro');
  box(g,.46,.31,.20,metal,0,.12,0,'Portasensor');
  box(g,.38,.135,.024,dark,0,.09,.118,'Pantalla del dinamómetro');
  const meter = Array.from({length: 10}, (_,i) =>
    box(g,.016,.032 + .006*i,.006,aqua,-.14+.031*i,.075,.135,'Indicador relativo de fuerza'));
  for (const x of [-.093,.093]) disk(g,.032,.025,light,x,-.095,.109,'Botón de control');
  const contact = disk(g,.148,.088,dark,0,.34,0,'Almohadilla de contacto');
  contact.rotation.x = 0;
  const actuator = disk(g,.087,.055,metal,0,.48,0,'Carga de demostración');
  actuator.rotation.x = 0;
  return t => {
    contact.position.y = .34 - .028*t;
    actuator.position.y = .49 - .09*t;
    for (const [i, bar] of meter.entries()) bar.visible = i <= t * 8.6;
    return 'Registro ilustrativo de fuerza aplicada';
  };
}

function emg(g, arm) {
  anatomicalReference(g,arm,/^(Ulna|Radio|Flexores del antebrazo|Extensor de los dedos)/,.96,
    [-.255,-.016,.035],[.03,0,-.38]);
  for (const [x,y] of [[-.27,.12],[-.34,-.095]]) {
    disk(g,.065,.016,light,x,y,.108,'Electrodo de superficie');
    disk(g,.028,.027,metal,x,y,.128,'Conector del electrodo');
    tube(g,.007,[[x,y,.142],[x+.03,y+.12,.29],[.01,y+.18,.24],[.22,.10,.08]],dark,'Cable del electrodo');
  }
  box(g,.46,.38,.105,polymer,.23,-.11,.026,'Monitor de EMG');
  box(g,.40,.22,.013,dark,.23,-.09,.088,'Pantalla de actividad relativa');
  const samples = Array.from({length: 24},(_,i) =>
    box(g,.009,.155,.01,aqua,.043 + i*.016,-.09,.102,'Señal electromiográfica ilustrativa'));
  return (t,phase) => {
    for (const [i, bar] of samples.entries()) {
      const envelope = Math.sin(Math.PI*(i+.5)/samples.length) ** 2;
      const wave = Math.abs(Math.sin(i*3.5+phase*19) * Math.sin(i*1.4-phase*29));
      bar.scale.y = .11 + .85 * envelope * (.21+t*.79) * wave;
    }
    return 'Actividad EMG de ejemplo · Señal simulada';
  };
}

function forcePlatform(g, leg) {
  box(g,.89,.087,.62,polymer,0,-.24,0,'Plataforma de fuerza');
  box(g,.86,.013,.59,metal,0,-.191,0,'Superficie de apoyo');
  const pointers = [];
  for (const x of [-.20,.20]) {
    for (const z of [-.19,.19]) box(g,.09,.045,.078,dark,x*1.7,-.303,z*1.33,'Apoyo de la plataforma');
    const foot = anatomicalReference(g,leg,/^Tarso/,.36,[x,-.125,.008],[0,0,0]);
    if (x > 0) foot.scale.x *= -1;
    const vector = new T.Group();
    vector.position.set(x,-.04,0);
    g.add(vector);
    const shaft = mesh(vector,new T.CylinderGeometry(.014,.014,.42,16),aqua,0,.21,0,'Componente vertical de reacción');
    const tip = mesh(vector,new T.ConeGeometry(.041,.091,22),aqua,0,.47,0,'Componente vertical de reacción');
    pointers.push({shaft,tip});
  }
  return t => {
    for (const [i,{shaft,tip}] of pointers.entries()) {
      const f = i === 0 ? .38 + .62*t : 1 - .62*t;
      shaft.scale.y = f;
      shaft.position.y = .21*f;
      tip.position.y = .42*f+.040;
    }
    return 'Transferencia de carga · Vectores cualitativos';
  };
}

function optical(g, arm) {
  const frame = new T.Group();
  g.add(frame);

  for (const x of [-.40,.40]) {
    box(frame,.177,.114,.142,polymer,x,.28,-.10,'Cámara óptica');
    disk(frame,.060,.018,light,x,.28,-.019,'Montura del objetivo');
    disk(frame,.048,.071,metal,x,.28,-.012,'Óptica de captura');
    disk(frame,.041,.027,dark,x,.28,.025,'Objetivo');
    disk(frame,.029,.003,mat(0x37526f,.18,.23),x,.28,.041,'Cristal óptico');
    box(frame,.014,.013,.007,aqua,x+.065,.307,-.023,'Indicador de captura');
    box(frame,.13,.029,.116,dark,x,.215,-.11,'Soporte orientable');
    for (const side of [-1,1]) tube(frame,.012,[[x,.22,-.11],[x+side*.065,.015,-.113],[x+side*.11,-.29,.025]],
      metal,'Trípode');
  }
  const segment = new T.Group();
  g.add(segment);
  anatomicalReference(segment,arm,/^(Húmero|Bíceps braquial|Tríceps)/,.73,[0,0,.14],[0,0,.25]);
  for (const y of [-.28,0,.28]) {
    mesh(segment,new T.SphereGeometry(.033,24,18),light,y*.11,y,.243,'Marcador óptico');
  }
  for (const x of [-.4,.4]) tube(frame,.004,[[x,.28,.018],[x*.51,.15,.087],[0,0,.182]],amber,'Línea de visión ilustrativa');
  return t => {
    segment.rotation.z = -.57 + 1.14*t;
    return 'Seguimiento de marcadores · Reconstrucción esquemática';
  };
}

export function makeInstruments(arm, leg) {
  const scene = new T.Group();
  const modes = new Map([
    ['goniometro', geometry(scene,'Goniómetro',analogGauge)],
    ['goniometro-aplicado', geometry(scene, 'Goniómetro aplicado al codo', group => appliedGauge(group, arm))],
    ['dinamometro', geometry(scene,'Dinamómetro manual',dynamometer)],
    ['emg', geometry(scene,'Electromiografía de superficie',group => emg(group,arm))],
    ['plataforma', geometry(scene,'Plataforma de fuerza',group => forcePlatform(group,leg))],
    ['opticos', geometry(scene,'Sistema óptico',group => optical(group,arm))],
  ]);
  let selected;
  const motion = (mode, phase) => {
    const current=modes.get(mode);
    if (!current) return '';
    if (current !== selected) {
      for (const object of modes.values()) object.group.visible = object === current;
      selected=current;
    }
    return current.apply(.5 - .5 * Math.cos(phase * Math.PI * 2),phase);
  };
  return {scene, motion};
}
