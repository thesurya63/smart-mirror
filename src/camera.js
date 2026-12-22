import * as THREE from 'three';
import { smooth } from './util.js';

const path = (...pts) => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));

// Opening glide: over the table and flowers to the skyline, then round past the wardrobe to the mirror.
const eye = path([2.75, 1.18, 1.95], [2.2, 1.24, 1.95], [1.95, 1.4, 1.5], [1.85, 1.5, 0.75]);
const look = path([-0.9, 0.62, -0.62], [-1.5, 0.95, -1.2], [-0.3, 1.2, -2.6], [0.9, 1.2, -2.3]);

const V = THREE.Vector3;
// Once they start talking, move in over his right shoulder until the screen is easy to read.
const closeEye = new V(1.92, 1.58, -0.58), closeLook = new V(0.84, 1.42, -2.24);
// For the touch, slide round to his right so his face, hand and the screen share the shot.
const touchEye = new V(1.98, 1.56, -1.3), touchLook = new V(0.98, 1.45, -1.98);

export function updateCamera(camera, timeline, t, mirror) {
  const opening = timeline.scene('opening'), greeting = timeline.scene('wake').lines[0], { touch, dive, surface } = timeline.cues;
  const k = smooth(t / opening.end), close = smooth((t - greeting.start) / 4.5);
  const target = look.getPoint(k).lerp(closeLook, close);
  // Slow drift keeps the held shot alive. Later scenes get their own moves in step 5.
  const drift = Math.max(0, t < surface ? t - greeting.start - 4.5 : t - surface) * 0.0012;
  camera.position.copy(eye.getPoint(k)).lerp(closeEye, close).lerp(target, Math.min(drift, 0.06));
  camera.fov = 40 - 11 * close;
  if (t < surface) {
    const side = smooth((t - touch + 3.4) / 2.6);
    camera.position.lerp(touchEye, side); target.lerp(touchLook, side); camera.fov += 5 * side;
    // Dive: straight at the glowing screen until it fills the picture
    const d = smooth((t - dive + 0.9) / 1.1);
    camera.position.lerp(mirror.centre.clone().addScaledVector(mirror.normal, 0.2).add(new V(0.12, 0, 0)), d); target.lerp(mirror.centre, d);
  }
  camera.lookAt(target);
  camera.updateProjectionMatrix();
}
