import * as THREE from 'three';
import { metres, rounded } from './shapes.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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
export function createMirror({ wood, black, lens, brass, dark }, picture) {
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
  const timber = (w, h, d, x, y, z, parent, r = 0.002, mat = wood) => mesh(metres(rounded(w, h, d, r, { step: 0.03 }), 0.5, w > h), mat, x, y, z, parent);

  // ---- Box. Its back rests on the legs at z = 0; the front face is at z = 0.09.
  const [iw, ih] = BUILD.inside, [depth, t] = BUILD.plank, y = STAND.centre;
  const ow = iw + 2 * t, oh = ih + 2 * t;
  timber(ow, t, depth, 0, y + ih / 2 + t / 2, depth / 2); timber(ow, t, depth, 0, y - ih / 2 - t / 2, depth / 2);
  timber(t, ih, depth, -iw / 2 - t / 2, y, depth / 2); timber(t, ih, depth, iw / 2 + t / 2, y, depth / 2);
  // Walnut splines across each corner, like handmade joinery
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const z of [0.02, 0.045, 0.07])
    mesh(new THREE.BoxGeometry(0.017, 0.017, 0.0034), dark, sx * (ow / 2 - 0.0082), y + sy * (oh / 2 - 0.0082), z);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { // slim brass corner plates, each with a screw
    const L = new THREE.Shape(), k = 0.05, b = 0.0125; [[0, 0], [k, 0], [k, b], [b, b], [b, k], [0, k]].forEach(([p, q], i) => L[i ? 'lineTo' : 'moveTo'](p, q)); L.closePath();
    const g = new THREE.ExtrudeGeometry(L, { depth: 0.0012, bevelEnabled: true, bevelSize: 0.0006, bevelThickness: 0.0005, bevelSegments: 2 });
    const plate = mesh(g, brass, sx * (ow / 2 - 0.0022), y + sy * (oh / 2 - 0.0022), depth - 0.0002); plate.rotation.z = sx > 0 ? (sy > 0 ? Math.PI : Math.PI / 2) : (sy > 0 ? -Math.PI / 2 : 0);
    mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.001, 20).rotateX(Math.PI / 2), black, sx * (ow / 2 - 0.0085), y + sy * (oh / 2 - 0.0085), depth + 0.0018);
  }
  // Brass dial on the side, and a row of fine speaker holes under the screen
  const dial = mesh(new THREE.CylinderGeometry(0.0135, 0.0135, 0.012, 48), brass, ow / 2 + 0.006, y - 0.09, 0.05); dial.rotation.z = Math.PI / 2;
  const holes = []; for (let i = 0; i < 40; i++) for (const r of [-1, 1]) { const h = new THREE.CircleGeometry(0.0011, 10); h.translate((i - 19.5) * 0.0042 + r * 0.00105, r * 0.0021, 0); holes.push(h); }
  mesh(mergeGeometries(holes), black, 0, y - oh / 2 + t / 2, depth + 0.0004);
  // Warm light hidden round the back edge
  const halo = new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffbf80, emissiveIntensity: 5 });
  for (const s of [-1, 1]) {
    mesh(new THREE.BoxGeometry(ow - 0.02, 0.005, 0.004), halo, 0, y + s * (oh / 2 - 0.006), -0.002).castShadow = false;
    mesh(new THREE.BoxGeometry(0.005, oh - 0.02, 0.004), halo, s * (ow / 2 - 0.006), y, -0.002).castShadow = false;
  }

  part = 'lip';
  const lip = BUILD.lip, lz = depth - 0.004;
  timber(iw, lip, 0.008, 0, y + ih / 2 - lip / 2, lz, front, 0.0015, dark); timber(iw, lip, 0.008, 0, y - ih / 2 + lip / 2, lz, front, 0.0015, dark);
  timber(lip, ih - 2 * lip, 0.008, -iw / 2 + lip / 2, y, lz, front, 0.0015, dark); timber(lip, ih - 2 * lip, 0.008, iw / 2 - lip / 2, y, lz, front, 0.0015, dark);
  const [vw, vh] = [iw - 2 * lip, ih - 2 * lip]; // fine brass line round the picture
  for (const s of [-1, 1]) { mesh(new THREE.BoxGeometry(vw + 0.005, 0.0025, 0.0012), brass, 0, y + s * (vh / 2 + 0.00125), depth + 0.0002); mesh(new THREE.BoxGeometry(0.0025, vh, 0.0012), brass, s * (vw / 2 + 0.00125), y, depth + 0.0002); }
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
  timber(0.52, 0.022, 0.125, 0, ledgeY, 0.0345, front, 0.004, dark);
  timber(2 * STAND.legs - 0.042, 0.042, 0.022, 0, 0.34, -0.0145, front, 0.003);
  timber(2 * STAND.legs - 0.042, 0.042, 0.022, 0, legH - 0.06, -0.0145, front, 0.003);
  // Brass feet, knobs and a small shelf with books and a bowl
  for (const s of [-1, 1]) {
    mesh(rounded(0.0445, 0.055, 0.0305, 0.003, { step: 0.02 }), brass, s * STAND.legs, 0.029, -0.0145);
    const knob = mesh(new THREE.CylinderGeometry(0.0115, 0.0125, 0.014, 40), brass, s * STAND.legs, ledgeY - 0.045, 0.0065); knob.rotation.x = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.003, 24), brass, s * 0.1, legH - 0.06, -0.0275).rotation.x = Math.PI / 2;
  }
  timber(0.45, 0.016, 0.19, 0, 0.37, -0.1, front, 0.004, dark);
  mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.43, 16), brass, 0, 0.405, -0.012).rotation.z = Math.PI / 2;
  const cover = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65 });
  [[0x31444d, 0.19, 0.026], [0xd8cdb9, 0.18, 0.02], [0xb4593f, 0.165, 0.023]].reduce((h, [c, w, th], i) => { mesh(rounded(w, th, 0.13, 0.003, { step: 0.03 }), cover(c), -0.1 + i * 0.004, h + th / 2, -0.105).rotation.y = i * 0.06; return h + th; }, 0.378);
  mesh(new THREE.LatheGeometry([[0, 0], [0.025, 0], [0.05, 0.028], [0.058, 0.055], [0.055, 0.056], [0.046, 0.03], [0.02, 0.007], [0, 0.006]].map((p) => new THREE.Vector2(...p)), 56), cover(0xe8e1d4), 0.11, 0.378, -0.1);
  // A line of light on the ledge that follows the conversation
  const voice = mesh(new THREE.BoxGeometry(0.3, 0.003, 0.0012), new THREE.MeshBasicMaterial({ color: 0x000000 }), 0, ledgeY, 0.0975);
  voice.castShadow = false; voice.userData.bake = false;
  const speakLight = ({ speak, hear, idle }) => voice.material.color.setRGB(0.25 * idle + 0.5 * speak + 0.45 * hear, 0.3 * idle + 2.2 * speak + 3 * hear, 0.4 * idle + 4 * speak + 1.7 * hear);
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
  return { speakLight, group: root, front, glass, reflection, centre, normal, touch };
}
