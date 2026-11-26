import * as THREE from 'three';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';
import { OrbitControls } from './vendor/controls/OrbitControls.js';
import { clone as cloneSkeleton } from './vendor/SkeletonUtils.js';
import { createHumanMotion } from './locomocion.js?v=detalle-1';
import { finishAtlas } from './acabado-anatomico.js?v=detalle-1';
import { createProjectionRenderer } from './proyeccion-3d.js?v=detalle-1';
import { createMotion, createPlayback } from './movimiento.js?v=detalle-1';

const loader = new GLTFLoader();
const sources = new Map();
const supplements = {
  mmss: 'mmss-musculos',
  mmii: 'mmii-musculos',
  respiracion: 'lobulos-pulmonares',
};
const views = {
  frontal: [0, .06],
  lateral: [Math.PI / 2, .06],
  posterior: [Math.PI, .06],
  superior: [0, Math.PI * .45],
  oblicua: [Math.PI / 5, .24],
};

export function illuminate(scene) {
  scene.add(new THREE.HemisphereLight(0xfff4e7, 0xa8b7d0, .47));
  for (const [position, intensity] of [[[2, 4, 5], 1.18], [[-3, 1, -4], .67], [[-4, 1, 2], .25]]) {
    const lamp = new THREE.DirectionalLight(0xffffff, intensity);
    lamp.position.set(...position);
    scene.add(lamp);
  }
}

export function configureModelLighting(renderer) {
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .86;
}

export async function loadAnatomy(spec) {
  if (!sources.has(spec.file)) {
    const loading = loader.loadAsync('./assets/modelos/' + spec.file + '.glb?v=auto-2')
      .then(async asset => {
        const extra = supplements[spec.file];
        if (extra) {
          const supplement = await loader.loadAsync('./assets/modelos/' + extra + '.glb?v=detalle-1');
          if (spec.file === 'respiracion') {
            const oldLungs = asset.scene.children.filter(mesh => mesh.userData.role === 'lung');
            asset.scene.remove(...oldLungs);
          }
          asset.scene.add(...[...supplement.scene.children]);
        }
        if (spec.file !== 'persona') finishAtlas(asset.scene);
        return asset;
      })
      .catch(error => { sources.delete(spec.file); throw error; });
    sources.set(spec.file, loading);
  }
  const data = await sources.get(spec.file);
  const human = spec.file === 'persona';
  const mesh = human ? cloneSkeleton(data.scene) : data.scene.clone(true);
  if (human) mesh.userData.label = 'Figura humana';
  const movement = human ? createHumanMotion(mesh, data.animations, Boolean(spec.motion)) : null;
  if (movement) movement(spec.motion?.[0].id ?? 'reposo', 0);
  const box = new THREE.Box3().setFromObject(mesh);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  if (box.isEmpty() || !Number.isFinite(size.length())) throw new Error('El modelo no contiene geometría');
  const factor = 1 / Math.max(size.x, size.y, size.z);
  const model = new THREE.Group();
  if (spec.motion) model.userData.motion = movement ?? createMotion(mesh, spec);
  mesh.position.sub(center);
  model.scale.setScalar(factor);
  model.add(mesh);
  if (spec.planes) {
    const planes = [
      ['Plano frontal', 0xf1ae62, 0, 0, size.x * 1.12, size.y * 1.03],
      ['Plano sagital', 0x6ca9f2, 0, Math.PI / 2, size.z * 1.9, size.y * 1.03],
      ['Plano transversal', 0x66d5a7, Math.PI / 2, 0, size.x * 1.12, size.z * 1.9],
    ];
    for (const [label, color, rx, ry, w, h] of planes) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({color, transparent: true, opacity: .18,
          depthWrite: false, side: THREE.DoubleSide}));
      plane.rotation.set(rx, ry, 0);
      plane.userData.label = label;
      model.add(plane);
    }
  }
  return model;
}

export function setTissueLayer(root, layer) {
  root?.traverse(mesh => {
    const tissue = mesh.userData.tissue;
    if (tissue) mesh.visible = layer === 'all' || tissue === layer;
  });
}

export function releaseAnatomy(root) {
  root?.traverse(mesh => {
    if (mesh.userData.deforming) mesh.geometry.dispose();
  });
}

export function readStructure(intersections) {
  for (const hit of intersections) {
    let label;
    for (let object = hit.object; object; object = object.parent) {
      if (!object.visible) { label = ''; break; }
      label ??= object.userData.label;
    }
    if (label) return label;
  }
  return '';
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
    configureModelLighting(renderer);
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
  illuminate(scene);
  host.append(surface);

  function view(name) {
    const [yaw, pitch] = angleForView(name);
    const radius = Math.max(1.92, 1.75 / camera.aspect);
    camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(radius);
    controls.update();
  }

  const observer = new ResizeObserver(() => {
    if (host.hidden || !host.clientWidth || !host.clientHeight) return;
    const firstFrame = camera.aspect === 1;
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(host.clientWidth, host.clientHeight);
    if (firstFrame) view('oblicua');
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
