import { BufferAttribute, Vector3 } from 'three';

const surfaceCode = /* glsl */ `
varying vec3 vSurfacePoint;
uniform vec3 reliefFrequency;
uniform vec3 reliefFactors;
uniform float reliefFiber;

float surfaceHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.13, 0.47, 0.73)) * 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float surfaceNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 t = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(surfaceHash(i), surfaceHash(i + vec3(1.,0.,0.)), t.x),
      mix(surfaceHash(i + vec3(0.,1.,0.)), surfaceHash(i + vec3(1.,1.,0.)), t.x), t.y),
    mix(
      mix(surfaceHash(i + vec3(0.,0.,1.)), surfaceHash(i + vec3(1.,0.,1.)), t.x),
      mix(surfaceHash(i + vec3(0.,1.,1.)), surfaceHash(i + vec3(1.,1.,1.)), t.x), t.y), t.z);
}

vec3 surfaceRelief() {
  vec3 p = vSurfacePoint * reliefFrequency;
  // Fade detail below a pixel to avoid shimmering during tracking and playback.
  vec3 footprint = max(abs(dFdx(p)), abs(dFdy(p)));
  float scale = max(max(footprint.x, footprint.y), footprint.z);
  float coarse = surfaceNoise(p * .24 + vec3(6.0, 11.3, 4.7));
  float fine = mix(surfaceNoise(p), .5, smoothstep(.32, 1.10, scale));
  float grooves = sin(6.283185 * (p.x + .37 * p.z + .24 * coarse));
  grooves *= 1. - smoothstep(.17, .60, scale);
  float height = (.18 * coarse + .58 * fine + .24 * reliefFiber * grooves) * reliefFactors.x;
  return vec3(height, coarse - .5, fine - .5 + .17 * reliefFiber * grooves);
}

vec3 surfaceNormal(vec3 eye, vec3 n, float h) {
  vec3 dx = dFdx(eye);
  vec3 dy = dFdy(eye);
  vec3 edgeX = cross(dy, n);
  vec3 edgeY = cross(n, dx);
  float determinant = dot(dx, edgeX);
  float scale = max(length(dx) + length(dy), 1e-6) /
    max(length(dFdx(vSurfacePoint)) + length(dFdy(vSurfacePoint)), 1e-6);
  vec3 bump = sign(determinant) * (dFdx(h) * edgeX + dFdy(h) * edgeY) * scale;
  return normalize(max(abs(determinant), 1e-9) * n - bump * (gl_FrontFacing ? 1.0 : -1.0));
}
`;

export function addSurfaceCoordinates(geometry, along) {
  if (geometry.hasAttribute('surfacePoint')) return;
  const {position} = geometry.attributes;
  const surface = position.array.slice();
  if (along) {
    const reference = Math.abs(along.x) < .85 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    const across = reference.cross(along).normalize();
    const depth = new Vector3().crossVectors(along, across);
    const point = new Vector3();
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      surface[3 * i] = point.dot(across);
      surface[3 * i + 1] = point.dot(along);
      surface[3 * i + 2] = point.dot(depth);
    }
  }
  geometry.setAttribute('surfacePoint', new BufferAttribute(surface, 3));
}

// A stable rest-position attribute keeps the surface attached to animated tissue.
export function addSurfaceRelief(material, {frequency, height, grain, roughness, fiber = 0}) {
  material.extensions = {...material.extensions, derivatives: true};
  material.customProgramCacheKey = () => 'studio-surface-v2';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      reliefFrequency: {value: frequency},
      reliefFactors: {value: [height, grain, roughness]},
      reliefFiber: {value: fiber},
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 surfacePoint;\nvarying vec3 vSurfacePoint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurfacePoint = surfacePoint;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + surfaceCode)
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        vec3 finish = surfaceRelief();
        float tone = 1.0 + reliefFactors.y * (.80 * finish.y + .20 * finish.z);
        diffuseColor.rgb *= vec3(tone + .018 * finish.y, tone, tone - .022 * finish.y);
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + reliefFactors.z * finish.y, .15, 1.0);
      `)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        normal = surfaceNormal(-vViewPosition, normal, finish.x);
      `);
  };
}
