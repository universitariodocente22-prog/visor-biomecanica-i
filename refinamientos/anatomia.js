import * as THREE from 'three';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';
import { OrbitControls } from './vendor/controls/OrbitControls.js';
import { clone as cloneSkeleton } from './vendor/SkeletonUtils.js';
import { createHumanMotion, groundLevel } from './locomocion.js?v=contraste-1';
import { finishAtlas, finishHuman } from './acabado-anatomico.js?v=movimiento-2';
import { createBodyAtlas, mirrorGeometry } from './cuerpo-anatomico.js?v=trote-1';
import { makeInstruments } from './instrumentos.js?v=referencias-gonio-1';
import { footprintGuide, gaitGirdles, posturalGuide, spinalGuide } from './guias-anatomicas.js?v=cinturas-2';
import { tissueDemo } from './tejidos-rodilla.js?v=meniscos-1';
import { lightModel } from './iluminacion-estudio.js?v=movimiento-2';
import { createProjectionRenderer } from './proyeccion-3d.js?v=detalle-1';
import { createMotion, createPlayback } from './movimiento.js?v=presion-1';

const loader = new GLTFLoader();
const textureLoader = new THREE.TextureLoader();
const sources = new Map();
const supplements = {
  mmss: 'mmss-musculos',
  mmii: 'mmii-musculos',
  respiracion: 'lobulos-pulmonares',
};
const views = {
  frontal: [0, .06],
  lateral: [Math.PI / 2, .06],
  'lateral-oblicua': [1.04, .12],
  'lateral-derecha': [-Math.PI / 2, .06],
  rodilla: [1.17, .11],
  meniscos: [-.22, 1.26],
  femoropatelar: [.65, .06],
  tobillo: [Math.PI, .08],
  torsion: [.55, .54],
  'palanca-craneo': [Math.PI / 2, .06],
  'palanca-pie': [Math.PI / 2, .06],
  'palanca-codo': [-Math.PI / 2, .06],
  posterior: [Math.PI, .06],
  superior: [0, Math.PI * .45],
  'cinturas': [.25, .97],
  oblicua: [Math.PI / 5, .24],
};

function loadSource(file) {
  if (!sources.has(file)) {
    const updated = file === 'tronco' || file === 'tendon-calcaneo';
    const loading = loader.loadAsync('./assets/modelos/' + file + '.glb?v=' + (updated ? 'estudio-1' : 'auto-2'))
      .then(async asset => {
        const extra = supplements[file];
        if (extra) {
          const supplement = await loader.loadAsync('./assets/modelos/' + extra + '.glb?v=detalle-1');
          if (file === 'respiracion') {
            const oldLungs = asset.scene.children.filter(mesh => mesh.userData.role === 'lung');
            asset.scene.remove(...oldLungs);
            const {scene: trunk} = await loadSource('tronco');
            const intercostals = trunk.children.find(node => node.userData.role === 'intercostal');
            if (intercostals) {
              const right = intercostals.clone();
              const left = intercostals.clone();
              left.geometry = mirrorGeometry(right.geometry);
              left.userData.label = 'Intercostales externos izquierdos';
              asset.scene.add(right, left);
            }
          }
          asset.scene.add(...[...supplement.scene.children]);
        }
        if (file === 'persona') {
          const skin = await textureLoader.loadAsync('./assets/modelos/piel-makehuman.jpg?v=estudio-1')
            .catch(() => null);
          if (skin) {
            skin.encoding = THREE.sRGBEncoding;
            skin.flipY = false;
            skin.anisotropy = 4;
          }
          finishHuman(asset.scene, skin);
        } else finishAtlas(asset.scene);
        return asset;
      })
      .catch(error => { sources.delete(file); throw error; });
    sources.set(file, loading);
  }
  return sources.get(file);
}

async function instrumentsWithAnatomy() {
  const [arm, leg] = await Promise.all([loadSource('mmss'), loadSource('mmii')]);
  return makeInstruments(arm.scene, leg.scene);
}

export async function loadAnatomy(spec) {
  const instruments = spec.file === 'instrumentos' ? await instrumentsWithAnatomy() : null;
  const data = instruments ?? await loadSource(spec.file);
  const human = spec.file === 'persona';
  let vertebrae;
  if (spec.motion?.some(({id}) => id === 'anclajes-costales')) {
    const {scene: spine} = await loadSource('columna');
    vertebrae = new Map();
    for (const node of spine.children) {
      const level = node.userData.label?.match(/^Vértebra torácica T (\d+)$/);
      if (level) vertebrae.set(Number(level[1]), node);
    }
  }
  const mesh = instruments ? data.scene : human ? cloneSkeleton(data.scene) : data.scene.clone(true);
  if (spec.page === 19) {
    const {scene} = await loadSource('tendon-calcaneo');
    mesh.add(...scene.clone(true).children);
  }
  if (human) mesh.userData.label = 'Figura humana';
  const movement = human ? createHumanMotion(mesh, data.animations, Boolean(spec.motion), spec.page) : null;
  if (movement) movement(spec.motion?.[0].id ?? 'reposo', 0);
  if (spec.page === 108) footprintGuide(mesh);
  const box = new THREE.Box3().setFromObject(mesh);
  if (spec.page === 99) box.max.y += .080; // Space for the airflow arrow above the trachea.
  const model = new THREE.Group();
  let atlas;
  let lastMode = spec.motion?.[0].id;
  let lastPhase = 0;
  if (human && spec.fullBody) {
    const assets = await Promise.all(['esqueleto', 'mmss', 'mmii', 'tronco'].map(async name =>
      ({name, scene: (await loadSource(name)).scene})));
    movement.reference();
    atlas = createBodyAtlas(mesh, assets, spec.page === 104 ? groundLevel : undefined);
    model.userData.disposeAtlas = atlas.dispose;
    // Transforms above were recorded from the rig's reference position.
    movement(spec.motion[0].id, 0);
    model.userData.tissueLayer = layer => {
      atlas.show(layer);
      model.userData.motion(lastMode, lastPhase);
    };
  }
  const posture = [43,47,50,51,54,62,72,88].includes(spec.page) ? posturalGuide(mesh, spec.page) : null;
  const girdles = spec.page === 104 ? gaitGirdles(mesh) : null;
  if (spec.motion) model.userData.motion = movement ? (mode, phase) => {
    lastMode = mode;
    lastPhase = phase;
    const compareGirdles = Boolean(girdles && mode?.endsWith('-cinturas'));
    const stage = movement(compareGirdles ? mode.replace(/-cinturas$/, '') : mode, phase);
    atlas?.update(movement.supportWeights(), movement.load(), movement.setSupports, movement.floorClearance());
    return girdles?.(compareGirdles) ?? posture?.(mode, phase) ?? stage;
  } : staticGuide();
  function staticGuide() {
    if (instruments) return instruments.motion;
    if (spec.page === 19) return tissueDemo(mesh);
    if ([60,83,85].includes(spec.page)) return spinalGuide(mesh, spec.page);
    return createMotion(mesh, spec, vertebrae);
  }
  if (spec.page === 90 && model.userData.motion) {
    const update = model.userData.motion;
    for (const mode of ['axial', 'flexion']) {
      update(mode, .5);
      mesh.updateWorldMatrix(true, true);
      mesh.traverseVisible(object => {
        if (object.isMesh) box.expandByObject(object);
      });
    }
    update(spec.motion[0].id, 0);
  }
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  if (box.isEmpty() || !Number.isFinite(size.length())) throw new Error('El modelo no contiene geometría');
  const factor = 1 / Math.max(size.x, size.y, size.z);
  mesh.position.sub(center);
  model.scale.setScalar(factor);
  model.add(mesh);
  if (spec.planes) {
    const planes = [
      ['frontal', 'Plano frontal', 'Eje anteroposterior', 0xf1ae62, 0, 0, size.x * 1.12, size.y * 1.03, size.z * 2.1],
      ['sagital', 'Plano sagital', 'Eje mediolateral', 0x6ca9f2, 0, Math.PI / 2, size.z * 1.9, size.y * 1.03, size.x * 1.7],
      ['transversal', 'Plano transversal', 'Eje longitudinal', 0x66d5a7, Math.PI / 2, 0, size.x * 1.12, size.z * 1.9, size.y],
    ];
    const panels = new Map();
    for (const [mode, label, axisLabel, color, rx, ry, w, h, length] of planes) {
      const panel = new THREE.Group();
      panel.visible = mode === spec.motion?.[0].id;
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({color, transparent: true, opacity: .18,
          depthWrite: false, side: THREE.DoubleSide}));
      plane.rotation.set(rx, ry, 0);
      plane.userData = {label, ownedGeometry: true, ownedMaterial: true};
      panel.add(plane);

      const axis = new THREE.Group();
      axis.userData.label = axisLabel;
      const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(plane.quaternion);
      axis.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
      const ink = new THREE.MeshBasicMaterial({color, toneMapped: false});
      const radius = size.y * .004;
      const headLength = size.y * .036;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 12), ink);
      shaft.userData = {ownedGeometry: true, ownedMaterial: true};
      axis.add(shaft);
      for (const sign of [-1, 1]) {
        const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 2.7, headLength, 14), ink);
        cap.position.y = sign * (length + headLength) / 2;
        if (sign < 0) cap.rotation.x = Math.PI;
        cap.userData.ownedGeometry = true;
        axis.add(cap);
      }
      panel.add(axis);
      model.add(panel);
      panels.set(mode, panel);
    }
    const motion = model.userData.motion;
    if (motion) model.userData.motion = (mode, phase) => {
      for (const [name, panel] of panels) panel.visible = name === mode;
      return motion(mode, phase);
    };
  }
  return model;
}

export function setTissueLayer(root, layer) {
  if (root?.userData.tissueLayer) {
    root.userData.tissueLayer(layer);
    return;
  }
  root?.traverse(mesh => {
    const tissue = mesh.userData.tissue;
    if (!tissue) return;
    const {role, label} = mesh.userData;
    const breathing = ['lung', 'diaphragm', 'diaphragm-guide'].includes(role) || label === 'Tráquea';
    const thoracicMechanics = layer === 'thoracic-mechanics' &&
      (tissue === 'support' || ['diaphragm', 'diaphragm-guide', 'intercostal'].includes(role));
    mesh.visible = layer === 'all' || tissue === layer || (layer === 'breathing' && breathing) || thoracicMechanics;
  });
}

export function releaseAnatomy(root) {
  root?.traverse(mesh => {
    mesh.userData.disposeAtlas?.();
    if (mesh.userData.deforming || mesh.userData.ownedGeometry) mesh.geometry.dispose();
    if (mesh.userData.ownedMaterial) mesh.material.dispose();
  });
}

export function readStructure(intersections) {
  let first = '';
  for (const hit of intersections) {
    let label;
    for (let object = hit.object; object; object = object.parent) {
      if (!object.visible) { label = ''; break; }
      label ??= object.userData.label;
    }
    if (!label) continue;
    if (hit.object.userData.overlayLabel) return label;
    first ||= label;
  }
  return first;
}

export function makeRotateHandler(canvas, {move, select}) {
  let press;
  canvas.addEventListener('pointerdown', event => {
    if (press || event.button !== 0) return;
    press = {id: event.pointerId, x: event.clientX, y: event.clientY, dragged: false};
  });
  canvas.addEventListener('pointermove', event => {
    if (press?.id !== event.pointerId) return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (!press.dragged && Math.hypot(dx, dy) <= 5) return;
    press.dragged = true;
    if (move) {
      canvas.setPointerCapture(event.pointerId);
      move(dx, dy);
    }
    press.x = event.clientX;
    press.y = event.clientY;
  });
  canvas.addEventListener('pointerup', event => {
    if (press?.id !== event.pointerId) return;
    if (!press.dragged) select(event);
    press = null;
  });
  for (const type of ['pointercancel', 'pointerleave']) {
    canvas.addEventListener(type, () => { press = null; });
  }
}

export function rayAt(event, canvas, camera, ray, point) {
  const box = canvas.getBoundingClientRect();
  point.set((event.clientX - box.left) / box.width * 2 - 1,
    1 - (event.clientY - box.top) / box.height * 2);
  ray.setFromCamera(point, camera);
}

export function angleForView(name) {
  return views[name] ?? views.oblicua;
}

export function createAnatomyViewer(host, showStructure) {
  const scene = new THREE.Scene();
  const canvas = document.createElement('canvas');
  const options = {antialias: true, alpha: true};
  const context = canvas.getContext('webgl2', options) ?? canvas.getContext('webgl', options);
  const renderer = context
    ? new THREE.WebGLRenderer({canvas, context, ...options})
    : createProjectionRenderer(document.createElement('canvas'));
  if (context) {
    lightModel(scene, renderer);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  }
  const camera = new THREE.PerspectiveCamera(37, 1, .025, 18);
  const surface = renderer.domElement;
  const controls = new OrbitControls(camera, surface);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.minDistance = .65;
  controls.maxDistance = 6;
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector2();
  let tree;
  let playback;
  let requestedView = 'oblicua';
  let hasViewport = false;
  host.append(surface);

  function view(name) {
    requestedView = name;
    const [yaw, pitch] = angleForView(name);
    const height = {rodilla: -.055, meniscos: -.056, femoropatelar: -.055, tobillo: -.38, 'palanca-craneo': .44, 'palanca-pie': -.42, 'palanca-codo': .15}[name];
    const detail = height !== undefined;
    const leverView = name.startsWith('palanca-');
    const radius = leverView ? Math.max(.86, .71 / camera.aspect)
      : Math.max(detail ? .72 : 1.68, (detail ? .61 : 1.58) / camera.aspect);
    camera.zoom = name === 'meniscos' ? 1.8 : 1;
    camera.updateProjectionMatrix();
    controls.target.set(0, height ?? 0, 0);
    camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(radius).add(controls.target);
    controls.update();
  }

  const observer = new ResizeObserver(() => {
    if (host.hidden || !host.clientWidth || !host.clientHeight) return;
    const firstFrame = !hasViewport;
    hasViewport = true;
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(host.clientWidth, host.clientHeight);
    if (firstFrame) view(requestedView);
  });
  observer.observe(host);

  makeRotateHandler(surface, {select(event) {
    if (!tree) return;
    rayAt(event, surface, camera, ray, point);
    const label = readStructure(ray.intersectObject(tree, true));
    if (label) showStructure(label);
  }});

  return {
    view,
    playback: () => playback,
    setLayer(layer) {
      setTissueLayer(tree, layer);
      renderer.invalidate?.();
    },
    release: releaseAnatomy,
    async load(spec) {
      return loadAnatomy(spec);
    },
    show(model) {
      if (tree) {
        scene.remove(tree);
        releaseAnatomy(tree);
      }
      tree = model;
      scene.add(tree);
      renderer.setModel?.(tree);
      playback = createPlayback(tree);
      view('oblicua');
      renderer.setAnimationLoop(time => {
        if (host.hidden) return;
        const changed = playback?.tick(time);
        controls.update();
        renderer.render(scene, camera, changed);
      });
    },
    stop() {
      renderer.setAnimationLoop(null);
    }
  };
}
