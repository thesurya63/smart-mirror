import * as THREE from 'three';
import { smooth } from './util.js';

const path = (...pts) => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));

// Opening glide: over the table and flowers to the skyline, then round past the wardrobe to the mirror.
const eye = path([2.75, 1.18, 1.95], [2.2, 1.24, 1.95], [1.95, 1.4, 1.5], [1.85, 1.5, 0.75]);
const look = path([-0.9, 0.62, -0.62], [-1.5, 0.95, -1.2], [-0.3, 1.2, -2.6], [0.9, 1.2, -2.3]);

// Once they start talking, move in over his right shoulder until the screen is easy to read.
const closeEye = new THREE.Vector3(1.64, 1.56, -0.4), closeLook = new THREE.Vector3(0.84, 1.42, -2.24);

export function updateCamera(camera, timeline, t) {
  const opening = timeline.scene('opening'), greeting = timeline.scene('wake').lines[0];
  const k = smooth(t / opening.end), close = smooth((t - greeting.start) / 4.5);
  const target = look.getPoint(k).lerp(closeLook, close);
  // Slow drift keeps the held shot alive. Later scenes get their own moves in step 5.
  const drift = Math.max(0, t - greeting.start - 4.5) * 0.0012;
  camera.position.copy(eye.getPoint(k)).lerp(closeEye, close).lerp(target, Math.min(drift, 0.1));
  camera.fov = 40 - 11 * close;
  camera.lookAt(target);
  camera.updateProjectionMatrix();
}
