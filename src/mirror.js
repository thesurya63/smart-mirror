import * as THREE from 'three';
import { rounded, metres } from './shapes.js';
import { createReflection } from './reflection.js';

export const MIRROR = { x: 0.95, y: 1.3, width: 0.86, height: 1.95 };

/** Walnut frame round a sheet of real mirror. Step 2 adds the display behind the glass. */
export function createMirror(wood, wallZ) {
  const group = new THREE.Group();
  const { width: w, height: h } = MIRROR, b = 0.032, d = 0.05;
  const bar = (bw, bh, x, y) => {
    const m = new THREE.Mesh(metres(rounded(bw, bh, d, 0.006), 0.6, bh > bw), wood);
    m.position.set(x, y, 0); m.castShadow = m.receiveShadow = true;
    group.add(m);
  };
  bar(b, h, -w / 2 + b / 2, 0); bar(b, h, w / 2 - b / 2, 0);
  bar(w - 2 * b, b, 0, h / 2 - b / 2); bar(w - 2 * b, b, 0, -h / 2 + b / 2);
  const z = wallZ + d / 2 + 0.002;
  group.position.set(MIRROR.x, MIRROR.y, z);

  const reflection = createReflection(new THREE.Vector3(0, 0, z), new THREE.Vector3(0, 0, 1));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 2 * b, h - 2 * b), new THREE.ShaderMaterial({
    uniforms: { map: { value: reflection.target.texture }, m: { value: reflection.matrix } },
    vertexShader: 'uniform mat4 m; varying vec4 p; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); p = m * w; gl_Position = projectionMatrix * viewMatrix * w; }',
    // Two-way glass reflects a little less than a normal mirror and is slightly cool
    fragmentShader: 'uniform sampler2D map; varying vec4 p; void main(){ gl_FragColor = vec4(texture2DProj(map, p).rgb * vec3(0.80, 0.83, 0.84), 1.0); }',
  }));
  glass.userData.bake = false;
  group.add(glass);
  return { group, glass, reflection };
}
