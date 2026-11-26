import { Matrix4, Vector3 } from 'three';

export function createProjectionRenderer(canvas) {
  const context = canvas.getContext('2d', {alpha: true});
  if (!context) throw new Error('No se puede crear el lienzo 3D');
  const standard = new Matrix4();
  const transform = new Matrix4();
  const origin = new Vector3();
  const posed = new Vector3();
  const light = new Vector3(.3, .75, 1).normalize();
  const a = new Vector3();
  const b = new Vector3();
  const normal = new Vector3();
  const lastCamera = new Matrix4();
  let items = [];
  let animation;
  let frame;
  let buffer;
  let depth;
  let translucentDepth;
  let needsUpdate = true;

  function readTexture(map) {
    const image = map?.image;
    if (!image?.width || !image?.height) return null;
    const textureCanvas = document.createElement('canvas');
    const scale = Math.min(1, 384 / Math.max(image.width, image.height));
    const width = textureCanvas.width = Math.max(1, Math.round(image.width * scale));
    const height = textureCanvas.height = Math.max(1, Math.round(image.height * scale));
    const textureContext = textureCanvas.getContext('2d');
    textureContext.drawImage(image, 0, 0, width, height);
    return {width, height, pixels: textureContext.getImageData(0, 0, width, height).data};
  }

  function setModel(model) {
    items = [];
    needsUpdate = true;
    model.updateMatrixWorld(true);
    model.traverse(object => {
      if (!object.isMesh) return;
      const positions = object.geometry.attributes.position;
      const index = object.geometry.index;
      const color = object.material.color;
      const vertices = new Float32Array(positions.count * 3);
      const triangles = (index?.count ?? positions.count) / 3;
      const shades = new Uint8ClampedArray(triangles * 3);
      const transparent = new Uint8Array(triangles);
      const texture = readTexture(object.material.map);
      const {uv, color: vertexColor} = object.geometry.attributes;
      const projected = new Float32Array(vertices.length);
      for (let p = 0; p < positions.count; p++) {
        origin.fromBufferAttribute(positions, p).toArray(vertices, p * 3);
      }
      const get = i => (index ? index.getX(i) : i) * 3;
      for (let i = 0; i < triangles; i++) {
        const p = get(i * 3);
        const q = get(i * 3 + 1);
        const r = get(i * 3 + 2);
        origin.fromArray(vertices, p);
        a.fromArray(vertices, q).sub(origin);
        b.fromArray(vertices, r).sub(origin);
        const facing = normal.crossVectors(a, b).normalize().dot(light);
        const diffuse = .30 + .60 * Math.max(0, facing) + .13 * Math.max(0, -facing);
        const shading = Math.pow(diffuse, 1 / 2.2);
        let red = 255, green = 255, blue = 255;
        if (texture && uv) {
          const u = (uv.getX(p / 3) + uv.getX(q / 3) + uv.getX(r / 3)) / 3;
          const v = (uv.getY(p / 3) + uv.getY(q / 3) + uv.getY(r / 3)) / 3;
          const column = Math.min(texture.width - 1, Math.max(0, Math.floor(u * texture.width)));
          const row = Math.min(texture.height - 1, Math.max(0, Math.floor(v * texture.height)));
          const start = (row * texture.width + column) * 4;
          red = texture.pixels[start];
          green = texture.pixels[start + 1];
          blue = texture.pixels[start + 2];
          transparent[i] = texture.pixels[start + 3] < object.material.alphaTest * 255;
        }
        const tint = vertexColor?.array;
        const tone = channel => tint ? (tint[p + channel] + tint[q + channel] + tint[r + channel]) / 3 : 1;
        shades[i * 3] = Math.pow(color.r * tone(0), 1 / 2.2) * shading * red;
        shades[i * 3 + 1] = Math.pow(color.g * tone(1), 1 / 2.2) * shading * green;
        shades[i * 3 + 2] = Math.pow(color.b * tone(2), 1 / 2.2) * shading * blue;
      }
      items.push({object, vertices, triangles, shades, transparent, projected, get, opacity: object.material.opacity});
    });
    items.sort((x, y) => y.opacity - x.opacity);
  }

  function draw(item, width, height) {
    const {object, vertices, projected, triangles, shades, transparent, opacity, get} = item;
    for (let part = object; part; part = part.parent) {
      if (!part.visible) return;
    }
    const matrix = transform.multiplyMatrices(standard, object.matrixWorld).elements;
    for (let j = 0; j < vertices.length; j += 3) {
      if (object.userData.deforming) posed.fromBufferAttribute(object.geometry.attributes.position, j / 3);
      else posed.fromArray(vertices, j);
      if (object.isSkinnedMesh) object.boneTransform(j / 3, posed);
      const {x, y, z} = posed;
      const w = matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15];
      projected[j] = ((matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12]) / w + 1) * width / 2;
      projected[j + 1] = (1 - (matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13]) / w) * height / 2;
      projected[j + 2] = w > 0 ? (matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14]) / w : Infinity;
    }
    const pixels = buffer.data;
    for (let i = 0; i < triangles; i++) {
      if (transparent[i]) continue;
      const p = get(i * 3);
      const q = get(i * 3 + 1);
      const r = get(i * 3 + 2);
      const [x0, y0, z0] = projected.subarray(p, p + 3);
      const [x1, y1, z1] = projected.subarray(q, q + 3);
      const [x2, y2, z2] = projected.subarray(r, r + 3);
      if (Math.max(z0, z1, z2) > 1) continue;
      const denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
      if (Math.abs(denom) < .02) continue;
      const left = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
      const right = Math.min(width - 1, Math.ceil(Math.max(x0, x1, x2)));
      const top = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
      const bottom = Math.min(height - 1, Math.ceil(Math.max(y0, y1, y2)));
      const kind = opacity < 1 ? translucentDepth : depth;
      for (let y = top; y <= bottom; y++) {
        for (let x = left; x <= right; x++) {
          const u = ((y1 - y2) * (x + .5 - x2) + (x2 - x1) * (y + .5 - y2)) / denom;
          const v = ((y2 - y0) * (x + .5 - x2) + (x0 - x2) * (y + .5 - y2)) / denom;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const z = z2 + u * (z0 - z2) + v * (z1 - z2);
          const pixel = y * width + x;
          if (z >= kind[pixel] || z >= depth[pixel]) continue;
          kind[pixel] = z;
          const offset = pixel * 4;
          const blend = pixels[offset + 3] ? opacity : 1;
          for (let c = 0; c < 3; c++) {
            pixels[offset + c] = pixels[offset + c] * (1 - blend) + shades[i * 3 + c] * blend;
          }
          pixels[offset + 3] = Math.max(pixels[offset + 3], opacity * 255);
        }
      }
    }
  }

  function render(scene, camera, changed) {
    if (!buffer) return;
    camera.updateMatrixWorld();
    standard.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (!needsUpdate && !changed && standard.equals(lastCamera)) return;
    lastCamera.copy(standard);
    needsUpdate = false;
    buffer.data.fill(0);
    depth.fill(Infinity);
    translucentDepth.fill(Infinity);
    for (const item of items) draw(item, canvas.width, canvas.height);
    context.putImageData(buffer, 0, 0);
  }

  return {
    domElement: canvas,
    setModel,
    invalidate() { needsUpdate = true; },
    render,
    setSize(width, height) {
      const ratio = Math.min(1, 620 / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      buffer = context.createImageData(canvas.width, canvas.height);
      depth = new Float32Array(canvas.width * canvas.height);
      translucentDepth = new Float32Array(depth.length);
      needsUpdate = true;
    },
    setAnimationLoop(callback) {
      cancelAnimationFrame(frame);
      animation = callback;
      if (!callback) return;
      const tick = time => {
        if (!animation) return;
        animation(time);
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }
  };
}
