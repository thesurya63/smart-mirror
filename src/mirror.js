import * as THREE from 'three';
import { metres, rounded } from './shapes.js';
import { createReflection } from './reflection.js';

// Sizes in metres. Planks, lip and monitor follow the owner's build guide. The owner chose a plain monitor
// with no mirror sheet, so the box is fitted round the monitor instead of round a 60 x 40 cm sheet.
export const BUILD = {
  screen: [0.48, 0.27],     // 22 inch, 16:9
  monitor: [0.50, 0.29],    // its casing
  inside: [0.504, 0.294],   // inside of the box
  plank: [0.09, 0.018],     // sides: 9 cm wide, 1.8 cm thick, so about 54 x 33 cm outside
  lip: 0.01,                // front lip hides the monitor's edge
};
// The guide gives no stand sizes. These put the middle of the screen at 1.42 m, for someone standing.
export const STAND = { x: 0.95, z: -2.3, centre: 1.42, tilt: THREE.MathUtils.degToRad(5), legs: 0.23, back: 0.6 };

/** Middle of the touch button, as a fraction of the screen from its top left. */
export const TOUCH = [1340 / 1920, 450 / 1080];

/** The smart "mirror": a monitor in a wooden box, on a free-standing wooden easel. */
export function createMirror(wood, black, lens, picture) {
  const root = new THREE.Group();            // on the floor
  const front = new THREE.Group();           // everything that leans back
  root.position.set(STAND.x, 0, STAND.z);
  front.rotation.x = -STAND.tilt;
  root.add(front);
  let part = 'box';                          // which part each piece belongs to, for the inside view
  const mesh = (geo, mat, x, y, z, parent = front) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; m.userData.part = part;
    parent.add(m);
    return m;
  };
  // Grain runs along the longest side of each piece
  const timber = (w, h, d, x, y, z, parent, r = 0.002) => mesh(metres(rounded(w, h, d, r, { step: 0.03 }), 0.5, w > h), wood, x, y, z, parent);

  // ---- Box. Its back rests on the legs at z = 0; the front face is at z = 0.09.
  const [iw, ih] = BUILD.inside, [depth, t] = BUILD.plank, y = STAND.centre;
  const ow = iw + 2 * t, oh = ih + 2 * t;
  timber(ow, t, depth, 0, y + ih / 2 + t / 2, depth / 2); timber(ow, t, depth, 0, y - ih / 2 - t / 2, depth / 2);
  timber(t, ih, depth, -iw / 2 - t / 2, y, depth / 2); timber(t, ih, depth, iw / 2 + t / 2, y, depth / 2);
  part = 'lip';
  const lip = BUILD.lip, lz = depth - 0.004;
  timber(iw, lip, 0.008, 0, y + ih / 2 - lip / 2, lz, front, 0.0015); timber(iw, lip, 0.008, 0, y - ih / 2 + lip / 2, lz, front, 0.0015);
  timber(lip, ih - 2 * lip, 0.008, -iw / 2 + lip / 2, y, lz, front, 0.0015); timber(lip, ih - 2 * lip, 0.008, iw / 2 - lip / 2, y, lz, front, 0.0015);
  const glassZ = depth - 0.0082;

  // ---- The monitor, held by two wooden bars
  part = 'monitor';
  mesh(rounded(...BUILD.monitor, 0.045, 0.006, { step: 0.06 }), black, 0, y, glassZ - 0.0008 - 0.0225);
  part = 'bars';
  for (const x of [-0.15, 0.15]) timber(0.03, ih, 0.018, x, y, 0.016);

  // Small speaker behind the monitor, firing down through the air holes. It is hidden inside the box,
  // so it takes no baked light; the inside view (step 4) shows it properly.
  part = 'speaker';
  const speaker = mesh(rounded(0.1, 0.042, 0.03, 0.006, { step: 0.03 }), new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.6 }), 0, y - ih / 2 + 0.024, 0.016);
  speaker.name = 'speaker'; speaker.userData.bake = false;

  // ---- Webcam on top of the frame, outside the mirror
  part = 'webcam';
  const top = y + oh / 2;
  mesh(rounded(0.034, 0.012, 0.05, 0.004, { step: 0.02 }), black, 0, top + 0.006, depth - 0.028);
  mesh(rounded(0.078, 0.03, 0.028, 0.013, { step: 0.01 }), black, 0, top + 0.027, depth - 0.016);
  const eye = mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.004, 32), lens, 0, top + 0.027, depth - 0.001); eye.rotation.x = Math.PI / 2;
  const ring = mesh(new THREE.TorusGeometry(0.0105, 0.0015, 10, 40), black, 0, top + 0.027, depth - 0.001);
  ring.name = 'webcam';

  // ---- Easel: two front legs, a ledge that carries the box, cross rails and a back leg
  part = 'stand';
  const legH = top - 0.05;
  for (const s of [-1, 1]) timber(0.042, legH, 0.028, s * STAND.legs, legH / 2 + 0.002, -0.0145, front, 0.004);
  const ledgeY = y - oh / 2 - 0.011;
  timber(0.52, 0.022, 0.125, 0, ledgeY, 0.0345, front, 0.004);
  timber(2 * STAND.legs - 0.042, 0.042, 0.022, 0, 0.34, -0.0145, front, 0.003);
  timber(2 * STAND.legs - 0.042, 0.042, 0.022, 0, legH - 0.06, -0.0145, front, 0.003);
  const hinge = new THREE.Vector3(0, legH - 0.06, -0.034).applyEuler(front.rotation);
  const strut = (a, b, w, d) => {
    const g = new THREE.Group(), v = b.clone().sub(a);
    g.position.copy(a).addScaledVector(v, 0.5);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize());
    root.add(g);
    return timber(w, v.length(), d, 0, 0, 0, g, 0.004);
  };
  strut(new THREE.Vector3(0, 0.006, -STAND.back), hinge, 0.042, 0.028);
  // Rail that stops the back leg sliding out
  const railY = 0.33, k = railY / hinge.y;
  strut(new THREE.Vector3(0, railY, -STAND.back + k * (hinge.z + STAND.back)), new THREE.Vector3(0, 0.34 * Math.cos(STAND.tilt), -0.34 * Math.sin(STAND.tilt) - 0.02), 0.03, 0.018);

  // ---- Power cable: out of the notch, down the back leg, along the floor to the wall
  const notch = new THREE.Vector3(0.1, y - 0.13, 0.004).applyEuler(front.rotation);
  const cable = new THREE.CatmullRomCurve3([notch.toArray(), [0.085, y - 0.27, notch.z - 0.045], [0.05, 1.0, -0.3], [0.03, 0.8, -0.37], [0.03, 0.2, -0.54], [0.06, 0.006, -0.64], [0.2, 0.004, -0.7], [0.32, 0.004, -0.79]].map((p) => new THREE.Vector3(...p)));
  mesh(new THREE.TubeGeometry(cable, 80, 0.0032, 8), black, 0, 0, 0, root);

  // ---- The screen: a bright picture under glass with a faint reflection of the room
  root.updateMatrixWorld(true);
  const centre = new THREE.Vector3(0, y, glassZ).applyMatrix4(front.matrixWorld);
  const normal = new THREE.Vector3(0, 0, 1).transformDirection(front.matrixWorld);
  const reflection = createReflection(centre, normal);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(...BUILD.screen), new THREE.ShaderMaterial({
    uniforms: { map: { value: reflection.target.texture }, m: { value: reflection.matrix }, picture: { value: picture } },
    vertexShader: 'uniform mat4 m; varying vec4 p; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); p = m * w; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'uniform sampler2D map, picture; varying vec4 p; varying vec2 vUv; void main(){ vec3 room = min(texture2DProj(map, p).rgb, vec3(4.0)); gl_FragColor = vec4(texture2D(picture, vUv).rgb * 1.7 + room * 0.025, 1.0); }',
  }));
  glass.position.set(0, y, glassZ);
  glass.userData.bake = false; glass.userData.part = 'monitor';
  front.add(glass);
  const touch = new THREE.Vector3((TOUCH[0] - 0.5) * BUILD.screen[0], y + (0.5 - TOUCH[1]) * BUILD.screen[1], glassZ).applyMatrix4(front.matrixWorld);
  return { group: root, front, glass, reflection, centre, normal, touch };
}
