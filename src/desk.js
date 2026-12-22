// The desk beside the mirror: a Mac Pro, display, keyboard, trackpad and a few everyday things.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { block, metres, rounded } from './shapes.js';
import { KEYBOARD, KEYS } from './typing.js';

export const DESK = { x0: 1.5, x1: 2.88, z0: -3.07, z1: -2.42, top: 0.74, screen: [2.06, 1.12, -2.84], keys: [2.02, 0.752, -2.59], seat: [2.02, -2.03] };

/** Drilled aluminium front of the tower: overlapping round hollows in a staggered grid. */
function lattice() {
  const c = document.createElement('canvas'); c.width = 880; c.height = 1960;
  const x = c.getContext('2d'), P = 98; x.fillStyle = '#c3c6ca'; x.fillRect(0, 0, c.width, c.height);
  for (let j = -1; j < 24; j++) for (let i = -1; i < 11; i++) {
    const cx = i * P + (j % 2 ? P / 2 : 0) + 24, cy = j * P * 0.866 + 30;
    let g = x.createLinearGradient(cx, cy - 46, cx, cy + 46); g.addColorStop(0, '#6d7074'); g.addColorStop(1, '#eceef0');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, 45, 0, 7); x.fill();
    g = x.createRadialGradient(cx, cy + 5, 4, cx, cy, 36); g.addColorStop(0, '#08090a'); g.addColorStop(0.75, '#17181a'); g.addColorStop(1, '#55585c');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, 35, 0, 7); x.fill();
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.52; x.fillStyle = '#000'; x.beginPath(); x.arc(cx + Math.cos(a) * 17, cy + Math.sin(a) * 17, 11, 0, 7); x.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function lettering() {
  const c = document.createElement('canvas'), k = 7000; c.width = KEYBOARD.w * k; c.height = KEYBOARD.d * k;
  const x = c.getContext('2d'); x.fillStyle = '#4a4b4e'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const { label, x: kx, z } of KEYS) { x.font = `500 ${label.length === 1 ? 46 : label.length < 4 ? 26 : 22}px Screen, sans-serif`; x.fillText(label.length === 1 ? label.toUpperCase() : label, (kx + KEYBOARD.w / 2) * k, (z + KEYBOARD.d / 2) * k); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}

export function createDesk({ walnut, black, brass, std }, picture, { chair, lamp, plant }) {
  const g = new THREE.Group(), { x0, x1, z0, z1, top } = DESK, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const add = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const alu = std({ color: 0xc6c9cd, metalness: 0.85, roughness: 0.34 }), steel = std({ color: 0xd4d6d9, metalness: 1, roughness: 0.16 });
  const dark = std({ color: 0x0d0e10, roughness: 0.32 }), keyMat = std({ color: 0xf1f1ef, roughness: 0.55 }), felt = std({ color: 0x54585c, roughness: 0.95 });

  // ---- Desk: walnut top, slim black frame, one drawer
  add(metres(rounded(x1 - x0, 0.032, z1 - z0, 0.007, { step: 0.03 }), 1.1), walnut, cx, top - 0.016, cz);
  for (const x of [x0 + 0.05, x1 - 0.05]) {
    for (const z of [z0 + 0.05, z1 - 0.05]) add(rounded(0.03, top - 0.032, 0.03, 0.004, { step: 0.08 }), black, x, (top - 0.032) / 2, z);
    add(rounded(0.03, 0.03, z1 - z0 - 0.13, 0.004, { step: 0.08 }), black, x, 0.1, cz);
  }
  add(rounded(x1 - x0 - 0.13, 0.03, 0.02, 0.004, { step: 0.08 }), black, cx, 0.62, z0 + 0.05);
  add(metres(rounded(0.42, 0.085, 0.5, 0.005, { step: 0.04 }), 1.1), walnut, x1 - 0.31, top - 0.076, cz + 0.05);
  add(rounded(0.12, 0.008, 0.012, 0.003, { step: 0.03 }), brass, x1 - 0.31, top - 0.076, cz + 0.305);
  add(rounded(0.86, 0.003, 0.34, 0.0014, { step: 0.03 }), felt, 2.08, top + 0.0015, z1 + -0.2);

  // ---- Display, 27 inch
  const [sx, sy, sz] = DESK.screen, W = 0.6, H = 0.3375;
  add(rounded(W + 0.024, H + 0.024, 0.02, 0.006, { step: 0.04 }), alu, sx, sy, sz - 0.0105);
  add(rounded(W + 0.02, H + 0.02, 0.002, 0.0008, { step: 0.06 }), dark, sx, sy, sz);
  const image = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: picture, color: new THREE.Color(0.8, 0.8, 0.8) }));
  image.position.set(sx, sy, sz + 0.0013); image.userData.bake = false; g.add(image);
  add(rounded(0.15, 0.27, 0.008, 0.003, { step: 0.03 }), alu, sx, top + 0.139, sz - 0.075).rotation.x = -0.1;
  add(rounded(0.15, 0.09, 0.012, 0.003, { step: 0.03 }), alu, sx, sy - 0.07, sz - 0.045).rotation.x = 1.25;
  add(rounded(0.18, 0.006, 0.19, 0.0025, { step: 0.03 }), alu, sx, top + 0.003, sz - 0.02);

  // ---- Keyboard and trackpad
  const kb = add(rounded(KEYBOARD.w, 0.006, KEYBOARD.d, 0.0025, { step: 0.03 }), alu, DESK.keys[0], top + 0.008, DESK.keys[2]), kz = DESK.keys[2]; kb.rotation.x = 0.035;
  const starts = (list) => list.reduce((a, q) => [...a, a.at(-1) + q.attributes.position.count], [0]);
  const caps = KEYS.map((k) => rounded(k.w, 0.003, k.d, 0.001, { step: 0.05 }).translate(k.x, 0.0042, k.z));
  const letters = KEYS.map((k) => { // each letter is a small see-through patch cut from one picture of the whole board
    const q = new THREE.PlaneGeometry(k.w - 0.003, k.d - 0.003).rotateX(-Math.PI / 2).translate(k.x, KEYBOARD.top + 0.00012, k.z), p = q.attributes.position, uv = q.attributes.uv;
    for (let n = 0; n < 4; n++) uv.setXY(n, p.getX(n) / KEYBOARD.w + 0.5, 0.5 - p.getZ(n) / KEYBOARD.d);
    return q;
  });
  const part = (list, mat, name) => { const m = new THREE.Mesh(mergeGeometries(list), mat); m.name = name; m.userData.starts = starts(list); m.receiveShadow = true; m.frustumCulled = false; kb.add(m); return m; };
  part(caps, keyMat, 'keycaps').castShadow = true;
  part(letters, std({ map: lettering(), transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1 }), 'keyletters').userData.bake = false;
  add(rounded(0.15, 0.007, 0.11, 0.0025, { step: 0.03 }), keyMat, DESK.keys[0] + 0.245, top + 0.0065, kz);

  // ---- Mac Pro: steel space frame and handles round a drilled aluminium body
  const px = x1 - 0.2, pz = z0 + 0.27, pw = 0.2, ph = 0.42, pd = 0.42, py = top + 0.035;
  add(rounded(pw, ph, pd, 0.012, { step: 0.03 }), alu, px, py + ph / 2, pz);
  add(new THREE.PlaneGeometry(pw - 0.02, ph - 0.02, 6, 12), std({ map: lattice(), metalness: 0.45, roughness: 0.38 }), px, py + ph / 2, pz + pd / 2 + 0.0008);
  for (const s of [-1, 1]) for (const f of [-1, 1]) {
    const ex = px + s * (pw / 2 - 0.006), ez = pz + f * (pd / 2 - 0.045);
    add(new THREE.CylinderGeometry(0.0095, 0.0095, 0.036, 24), steel, ex, top + 0.018, ez);
  }
  for (const f of [-1, 1]) {
    const e = pw / 2 - 0.006, z = pz + f * (pd / 2 - 0.045), y = py + ph;
    const loop = new THREE.CatmullRomCurve3([[-e, -0.01], [-e, 0.026], [-e + 0.008, 0.042], [-e + 0.026, 0.05], [0, 0.05], [e - 0.026, 0.05], [e - 0.008, 0.042], [e, 0.026], [e, -0.01]].map(([a, b]) => new THREE.Vector3(px + a, y + b, z)));
    add(new THREE.TubeGeometry(loop, 70, 0.0095, 20), steel, 0, 0, 0);
  }
  // Cables: tower to display, and keyboard side tidy
  const wire = (pts, r = 0.0026) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 60, r, 8), black, 0, 0, 0);
  wire([[px - 0.04, top + 0.1, pz - pd / 2 - 0.001], [px - 0.1, top + 0.02, z0 + 0.03], [sx + 0.2, top + 0.006, z0 + 0.05], [sx + 0.04, top + 0.03, z0 + 0.08], [sx, sy - 0.09, sz - 0.03]]);
  wire([[px, top + 0.08, pz - pd / 2], [px, top + 0.02, z0 + 0.02], [px, 0.5, z0 + 0.012], [px + 0.03, 0.1, z0 + 0.012], [px + 0.1, 0.006, z0 + 0.03]], 0.0034);

  // ---- Everyday things: mug, notebook and pen, lamp, small plant
  const mugMat = std({ color: 0xd97757, roughness: 0.35 }), mx = x0 + 0.2, mz = z1 - 0.16;
  add(new THREE.LatheGeometry([[0, 0], [0.036, 0], [0.04, 0.004], [0.041, 0.09], [0.0385, 0.092], [0.0365, 0.088], [0.036, 0.008], [0, 0.008]].map(([a, b]) => new THREE.Vector2(a, b)), 48), mugMat, mx, top, mz);
  add(new THREE.TorusGeometry(0.024, 0.0052, 12, 32, Math.PI * 1.1).rotateZ(-Math.PI * 0.55), mugMat, mx + 0.04, top + 0.047, mz);
  add(new THREE.CylinderGeometry(0.0362, 0.0362, 0.002, 40), std({ color: 0x2a160c, roughness: 0.15 }), mx, top + 0.074, mz);
  const nb = add(rounded(0.15, 0.014, 0.21, 0.004, { step: 0.03 }), std({ color: 0x2f3b45, roughness: 0.7 }), x1 - 0.17, top + 0.007, z1 - 0.125); nb.rotation.y = -0.18;
  add(new THREE.CylinderGeometry(0.0038, 0.0038, 0.135, 16).rotateX(Math.PI / 2), brass, x1 - 0.17, top + 0.018, z1 - 0.12).rotation.y = 0.35;
  lamp.position.set(x0 + 0.17, top, z0 + 0.2); g.add(lamp);
  plant.position.set(sx + 0.36, top, z0 + 0.13); plant.scale.setScalar(0.8); g.add(plant);
  chair.position.set(DESK.seat[0], 0, DESK.seat[1]); chair.rotation.y = Math.PI; g.add(chair);
  return g;
}
