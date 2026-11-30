import {
  ACESFilmicToneMapping, DataTexture, DataUtils, DirectionalLight, EquirectangularReflectionMapping,
  HalfFloatType, HemisphereLight, LinearFilter, RGBAFormat, sRGBEncoding, Vector3,
} from 'three';

let studio;
const panels = [
  {direction: new Vector3(-.53, .76, .61).normalize(), spread: 19, rgb: [2.4, 2.21, 1.98]},
  {direction: new Vector3(.70, .42, -.63).normalize(), spread: 28, rgb: [1.43, 1.73, 2.12]},
  {direction: new Vector3(.66, .15, .58).normalize(), spread: 8, rgb: [.50, .56, .64]},
];

function studioEnvironment() {
  if (studio) return studio;
  const width = 128;
  const height = 64;
  const data = new Uint16Array(width * height * 4);
  const direction = new Vector3();
  for (let j = 0; j < height; j++) {
    const latitude = ((j + .5) / height - .5) * Math.PI;
    for (let i = 0; i < width; i++) {
      const longitude = ((i + .5) / width - .5) * 2 * Math.PI;
      direction.set(Math.cos(latitude) * Math.cos(longitude), Math.sin(latitude),
        Math.cos(latitude) * Math.sin(longitude));
      const energy = panels.map(panel => Math.exp((direction.dot(panel.direction) - 1) * panel.spread));
      const index = (j * width + i) * 4;
      for (let c = 0; c < 3; c++) {
        const ambient = .12 + .075 * Math.max(0, direction.y);
        data[index + c] = DataUtils.toHalfFloat(panels.reduce((sum, panel, n) =>
          sum + panel.rgb[c] * energy[n], ambient));
      }
      data[index + 3] = DataUtils.toHalfFloat(1);
    }
  }
  studio = new DataTexture(data, width, height, RGBAFormat, HalfFloatType);
  studio.mapping = EquirectangularReflectionMapping;
  studio.magFilter = studio.minFilter = LinearFilter;
  studio.needsUpdate = true;
  return studio;
}

export function lightModel(scene, renderer) {
  if (!renderer) return;
  renderer.outputEncoding = sRGBEncoding;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = .94;
  const studioSupported = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float');
  if (studioSupported) scene.environment = studioEnvironment();
  scene.add(new HemisphereLight(0xfff4e8, 0x748697, studioSupported ? .26 : .45));
  for (const [xyz, rgb, energy] of [
    [[-3, 4, 4], 0xfff3e7, 1.15],
    [[3, 3, -4], 0xe0ebff, .72],
    [[4, 2, 2], 0xf6f7ff, .37],
  ]) {
    const light = new DirectionalLight(rgb, energy);
    light.position.set(...xyz);
    scene.add(light);
  }
}
