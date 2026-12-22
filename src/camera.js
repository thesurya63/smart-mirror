import * as THREE from 'three';
import { smooth } from './util.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z);

// Opening glide: starts by the flowers with the sofa behind, ends facing the mirror wall.
const eye = new THREE.CatmullRomCurve3([v(0.15, 0.86, 1.95), v(-0.35, 1.05, 1.95), v(-0.55, 1.3, 1.75), v(-0.1, 1.45, 1.35)]);
const look = new THREE.CatmullRomCurve3([v(1.75, 0.56, 0.35), v(1.75, 0.7, -0.5), v(1.25, 1.0, -2.0), v(0.75, 1.18, -3.1)]);

export function updateCamera(camera, timeline, t) {
  const opening = timeline.scene('opening');
  const k = smooth(t / opening.end);
  // A breath of extra drift keeps the held shot alive. Later scenes get their own moves in step 5.
  const drift = Math.max(0, t - opening.end) * 0.002;
  const target = look.getPoint(k);
  camera.position.copy(eye.getPoint(k)).lerp(target, Math.min(drift, 0.15));
  camera.fov = 42;
  camera.lookAt(target);
  camera.updateProjectionMatrix();
}
