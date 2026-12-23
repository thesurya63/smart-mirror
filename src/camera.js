import * as THREE from 'three';
import { smooth } from './util.js';

const path = (...pts) => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));

// Opening glide: over the table and flowers to the skyline, then round past the wardrobe to the mirror.
const eye = path([2.75, 1.18, 1.95], [2.2, 1.24, 1.95], [1.95, 1.4, 1.5], [1.85, 1.5, 0.75]);
const look = path([-0.9, 0.62, -0.62], [-1.5, 0.95, -1.2], [-0.3, 1.2, -2.6], [0.9, 1.2, -2.3]);

const V = THREE.Vector3;
// Once they start talking, move in over his right shoulder until the screen is easy to read.
const closeEye = new V(1.92, 1.58, -0.58), closeLook = new V(1.06, 1.4, -2.24);
// For the touch, slide round to his right so his face, hand and the screen share the shot.
const touchEye = new V(1.98, 1.56, -1.3), touchLook = new V(0.98, 1.45, -1.98);

/** Cuts while he moves about: [from this moment, eye, look, lens, where the eye drifts to]. */
function shots(timeline) {
  const L = Object.fromEntries(timeline.scenes.flatMap((s) => s.lines).map((l) => [l.id, l])), { sit, stand } = timeline.cues, on = (id) => L[id].start - 0.25;
  const face = [[1.32, 1.3, -2.72], [2.02, 1.14, -2.02], 40, [1.38, 1.3, -2.66]], insert = [[1.3, 1.5, -1.25], [0.96, 1.41, -2.3], 34, [1.24, 1.49, -1.36]];
  return [
    [L['wake-1'].end + 0.15, [1.75, 1.5, -0.35], [0.12, 1.2, -2.4], 42, [1.55, 1.5, -0.55]],   // he walks to the shelf
    [L['briefing-1'].start + 0.9, [-0.12, 1.29, -2.1], [-0.52, 1.04, -2.67], 37, [-0.14, 1.28, -2.13]],   // his hand and the cloth
    [on('briefing-2'), [0.36, 1.58, -1.42], [-0.62, 1.24, -2.4], 46, [0.31, 1.57, -1.47]],         // the mirror's view of him
    [on('briefing-3'), ...insert],
    [on('briefing-4'), [0.16, 1.64, -1.5], [-0.62, 1.42, -2.42], 42, [0.1, 1.63, -1.56]],         // closer
    [on('briefing-5'), [0.2, 1.5, 0.7], [0.45, 1.15, -2.2], 46, [0.45, 1.5, 0.6]],               // over to the desk
    [sit, ...face],
    [on('briefing-7'), [2.72, 1.58, -1.1], [1.62, 1.12, -2.75], 44, [2.62, 1.56, -1.2]],         // both screens
    [on('briefing-8'), ...face],
    [L['briefing-8'].end + 0.25, [1.79, 0.98, -2.76], [2.0, 0.785, -2.54], 40, [1.82, 0.97, -2.75]],  // his hands
    [L['email-0'].start - 2.5, [2.3, 1.32, -2.2], [2.06, 1.04, -2.8], 44, [2.26, 1.29, -2.26]],     // the dashboard on the Mac
    [on('email-0'), [2.66, 1.57, -1.16], [1.62, 1.12, -2.75], 44, [2.6, 1.55, -1.22]],
    [on('email-1'), ...face],
    [on('email-2'), ...insert],                                                                  // the draft
    [on('email-3'), ...face],
    [on('email-4'), ...insert],
    [stand, [0.05, 1.55, -0.7], [1.25, 1.33, -2.0], 44, [0.12, 1.55, -0.8]],                     // back to the mirror
    [on('how-1'), null],
    [L['goodbye-1'].start + 0.55, [0.4, 1.5, -2.62], [0.8, 1.45, -0.3], 43, [0.36, 1.5, -2.7]],     // from beside the mirror: he smiles, then leaves
  ];
}
let list;

export function updateCamera(camera, timeline, t, mirror) {
  list ??= shots(timeline);
  const i = list.findLastIndex((s) => t >= s[0]);
  if (i >= 0 && list[i][1]) {
    const [from, a, look, fov, b] = list[i];
    camera.position.set(...a).lerp(new V(...b), (t - from) / ((list[i + 1]?.[0] ?? timeline.duration) - from));
    camera.fov = fov; camera.lookAt(...look); camera.updateProjectionMatrix();
    return;
  }
  const opening = timeline.scene('opening'), greeting = timeline.scene('wake').lines[0], { touch, dive, surface } = timeline.cues;
  const k = smooth(t / opening.end), close = smooth((t - greeting.start) / 4.5);
  const target = look.getPoint(k).lerp(closeLook, close);
  // Slow drift keeps the held shot alive. Later scenes get their own moves in step 5.
  const drift = Math.max(0, t < surface ? t - greeting.start - 4.5 : t - surface) * 0.0012;
  camera.position.copy(eye.getPoint(k)).lerp(closeEye, close).lerp(target, Math.min(drift, 0.06));
  camera.fov = 40 - 7 * close;
  if (t < surface) {
    const side = smooth((t - touch + 3.4) / 2.6);
    camera.position.lerp(touchEye, side); target.lerp(touchLook, side); camera.fov += side;
    // Dive: straight at the glowing screen until it fills the picture
    const d = smooth((t - dive + 0.9) / 1.1);
    camera.position.lerp(mirror.centre.clone().addScaledVector(mirror.normal, 0.2).add(new V(0.12, 0, 0)), d); target.lerp(mirror.centre, d);
  }
  camera.lookAt(target);
  camera.updateProjectionMatrix();
}
