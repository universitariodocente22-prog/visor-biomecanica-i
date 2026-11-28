import * as THREE from 'three';
import { MindARThree } from './vendor/mindar-image-three.prod.js';
import { angleForView, loadAnatomy, makeRotateHandler, rayAt, readStructure, releaseAnatomy, setTissueLayer } from './anatomia.js?v=fluidez-1';
import { lightModel } from './iluminacion-estudio.js?v=estudio-1';
import { createPlayback } from './movimiento.js?v=diafragma-1';

export function createScanner(container, targets) {
  const engine = new MindARThree({
    container, imageTargetSrc: '', maxTrack: 1,
    uiLoading: 'no', uiScanning: 'no', uiError: 'no',
    warmupTolerance: 3, missTolerance: 5
  });
  lightModel(engine.scene, engine.renderer);
  // MindAR uses the native pixel ratio by default. Cap the 3D overlay
  // independently of the camera feed and the recognition resolution.
  engine.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
  const canvas = engine.renderer.domElement;
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pins = new THREE.Group();
  const mount = new THREE.Group();
  const pose = new THREE.Group();
  mount.add(pose);
  mount.rotation.x = .54;
  const hits = [];
  let run;
  let active;
  let playback;
  let generation = 0;
  let targetDownload;

  function loadTargets(file) {
    if (targetDownload?.file === file) return targetDownload.blob;
    const download = {file, blob: fetch(file).then(response => {
      if (!response.ok) throw new Error('No se pudo descargar el índice de ilustraciones');
      return response.blob();
    }).catch(error => {
      if (targetDownload === download) targetDownload = null;
      throw error;
    })};
    targetDownload = download;
    return download.blob;
  }

  function clearFigure() {
    generation++;
    active?.anchor.group.remove(pins, mount);
    pins.traverse(object => {
      if (!object.isMesh) return;
      object.geometry.dispose();
      object.material.map?.dispose();
      object.material.dispose();
    });
    pins.clear();
    releaseAnatomy(pose);
    pose.clear();
    hits.length = 0;
    playback = null;
    active = null;
  }

  function addPoints(item, ratio, area) {
    const [left, bottom, width, height] = area;
    const radius = Math.min(.036, ratio / 6);
    for (const [index, point] of item.points.entries()) {
      const marker = new THREE.Mesh(new THREE.CircleGeometry(radius, 24),
        new THREE.MeshBasicMaterial({color: 0x10647b, side: THREE.DoubleSide}));
      marker.position.set(left + width * point.x - .5, bottom + height * (1 - point.y) - ratio / 2, .016);
      marker.userData.index = index;
      const ink = document.createElement('canvas');
      ink.width = ink.height = 96;
      const ctx = ink.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 57px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(index + 1, 48, 49);
      const number = new THREE.Mesh(new THREE.PlaneGeometry(radius * 1.65, radius * 1.65),
        new THREE.MeshBasicMaterial({map: new THREE.CanvasTexture(ink), transparent: true, depthWrite: false, side: THREE.DoubleSide}));
      number.position.z = .003;
      marker.add(number);
      pins.add(marker);
      hits.push(marker);
    }
  }

  function setView(name) {
    const [yaw, pitch] = angleForView(name);
    pose.rotation.set(-pitch, -yaw, 0, 'YXZ');
  }

  async function activate(anchor, target) {
    if (!run) return;
    clearFigure();
    const id = generation;
    const {item, ratio} = target;
    const [left, bottom, width, height] = target.wide ? item.area : [0,0,1,ratio];
    active = {anchor, item};
    addPoints(item, ratio, [left, bottom, width, height]);
    anchor.group.add(pins, mount);
    pins.visible = true;
    mount.visible = false;
    run.callbacks.found(item);
    if (!item.anatomy) return;
    try {
      const model = await loadAnatomy(item.anatomy);
      if (generation !== id || !run) {
        releaseAnatomy(model);
        return;
      }
      const scale = Math.min(.9, Math.max(.46, height * .73));
      mount.scale.setScalar(scale);
      mount.position.set(left + width / 2 - .5, bottom + height / 2 - ratio / 2, scale * .32);
      pose.add(model);
      playback = createPlayback(model);
      setView('oblicua');
      mount.visible = true;
      pins.visible = false;
      run.callbacks.model(item);
    } catch (error) {
      if (generation === id) run?.callbacks.modelError?.();
      console.warn('El modelo de esta ilustración no pudo cargarse', error);
    }
  }

  for (const [index, target] of targets.entries()) {
    const anchor = engine.addAnchor(index);
    anchor.onTargetFound = () => { void activate(anchor, target); };
    anchor.onTargetLost = () => {
      if (active?.anchor !== anchor) return;
      clearFigure();
      run?.callbacks.lost();
    };
  }

  function releaseCamera() {
    engine.renderer.setAnimationLoop(null);
    if (engine.video?.srcObject) {
      if (engine.controller) {
        engine.stop();
        engine.controller.dispose();
        engine.controller = null;
      } else {
        engine.video.srcObject.getTracks().forEach(track => track.stop());
        engine.video.remove();
      }
    } else {
      engine.video?.remove();
    }
  }

  function stop() {
    const session = run;
    run = null;
    clearFigure();
    for (const anchor of engine.anchors) {
      anchor.visible = false;
      anchor.group.visible = false;
    }
    if (session?.started) releaseCamera();
  }

  makeRotateHandler(canvas, {
    move(dx, dy) {
      if (!active || !mount.visible) return;
      pose.rotation.y += dx * .013;
      pose.rotation.x += dy * .013;
    },
    select(event) {
      if (!active) return;
      rayAt(event, canvas, engine.camera, ray, pointer);
      if (mount.visible) {
        const label = readStructure(ray.intersectObject(pose, true));
        if (label) run?.callbacks.structure(label);
      } else {
        const hit = ray.intersectObjects(hits, false)[0];
        if (hit) run?.callbacks.open(hit.object.userData.index);
      }
    },
  });

  return {
    stop,
    setView,
    playback: () => playback,
    isTracking: () => Boolean(active),
    setLayer: layer => setTissueLayer(pose.children[0], layer),
    hasAnatomy: () => pose.children.length > 0,
    showAnatomy(enabled) {
      mount.visible = enabled && pose.children.length > 0;
      pins.visible = !mount.visible;
    },
    selectPoint(index) {
      for (const hit of hits) {
        hit.material.color.setHex(hit.userData.index === index ? 0x935300 : 0x10647b);
      }
    },
    async start(file, callbacks) {
      const session = {callbacks, started: false};
      run = session;
      try {
        const blob = await loadTargets(file);
        if (run !== session) return;
        const url = URL.createObjectURL(blob);
        try {
          engine.imageTargetSrc = url;
          await engine.start();
        } finally {
          URL.revokeObjectURL(url);
        }
        if (run !== session) {
          releaseCamera();
          return;
        }
        session.started = true;
        engine.video.style.zIndex = '0';
        engine.renderer.setAnimationLoop(time => {
          if (active && mount.visible) playback?.tick(time);
          engine.renderer.render(engine.scene, engine.camera);
        });
      } catch (error) {
        releaseCamera();
        if (run === session) {
          stop();
          throw error;
        }
      }
    }
  };
}
