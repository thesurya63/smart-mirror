// A Raspberry Pi 4 sized computer: 85 x 56 mm board with its real connector layout. Faces +z.
import * as THREE from 'three';
import { rounded } from './shapes.js';
import { rng } from './util.js';

const MM = 0.001, BW = 85, BH = 56;

function boardTexture() {
  const c = document.createElement('canvas'); c.width = 1700; c.height = 1120;
  const x = c.getContext('2d'), r = rng(5), S = 20;
  x.fillStyle = '#0d5a34'; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = '#17774a'; x.lineWidth = 3;
  for (let i = 0; i < 230; i++) { // traces run straight with 45 degree bends
    let px = r() * c.width, py = r() * c.height; x.beginPath(); x.moveTo(px, py);
    for (let k = 0; k < 4; k++) { const a = Math.round(r() * 8) * Math.PI / 4, d = 30 + r() * 150; px += Math.cos(a) * d; py += Math.sin(a) * d; x.lineTo(px, py); }
    x.stroke();
  }
  for (let i = 0; i < 420; i++) { x.fillStyle = r() < 0.6 ? '#c9a24a' : '#0a4226'; x.beginPath(); x.arc(r() * c.width, r() * c.height, 3 + r() * 3, 0, 7); x.fill(); }
  for (const [hx, hy] of [[3.5, 3.5], [61.5, 3.5], [3.5, 52.5], [61.5, 52.5]]) {
    x.fillStyle = '#d2ab52'; x.beginPath(); x.arc(hx * S, hy * S, 3 * S, 0, 7); x.fill(); x.fillStyle = '#0b0d10'; x.beginPath(); x.arc(hx * S, hy * S, 1.35 * S, 0, 7); x.fill();
  }
  x.fillStyle = '#e8efe9'; x.font = '600 44px Screen, sans-serif'; x.fillText('Raspberry Pi 4', 13 * S, 15.5 * S); x.font = '400 28px Screen, sans-serif'; x.fillText('2 GB', 13 * S, 17.6 * S);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function createPi() {
  const g = new THREE.Group(), std = (o) => new THREE.MeshStandardMaterial(o);
  const steel = std({ color: 0xc9ccd0, metalness: 0.95, roughness: 0.32 }), dark = std({ color: 0x101113, roughness: 0.55 }), hole = std({ color: 0x050506, roughness: 0.8 });
  const gold = std({ color: 0xd8b25a, metalness: 1, roughness: 0.3 }), blue = std({ color: 0x1f63d6, roughness: 0.5 }), part = std({ color: 0x8d7d68, roughness: 0.6 });
  const put = (geo, mat, x, y, z) => { // millimetres from the board's lower left, z above its face
    const m = new THREE.Mesh(geo, mat); m.position.set((x - BW / 2) * MM, (y - BH / 2) * MM, z * MM); m.castShadow = m.receiveShadow = true; g.add(m); return m;
  };
  const block = (w, h, d, mat, x, y, z = d / 2, r = 0.4) => put(rounded(w * MM, h * MM, d * MM, r * MM, { step: 0.02 }), mat, x, y, z);

  block(BW, BH, 1.5, std({ color: 0x0c4a2b, roughness: 0.45 }), BW / 2, BH / 2, -0.75, 0.5);
  put(new THREE.PlaneGeometry((BW - 0.8) * MM, (BH - 0.8) * MM), std({ map: boardTexture(), roughness: 0.38, metalness: 0.1 }), BW / 2, BH / 2, 0.04);
  const chip = block(15, 15, 2.2, steel, 29.5, 31);
  block(14, 10, 1.1, dark, 46, 31.5); block(8, 8, 1, dark, 61, 38); block(12, 10, 1.4, steel, 11, 42); block(6, 6, 1, dark, 13, 22);
  // 40 pin header
  block(51, 5, 2.5, dark, 32.5, 52.5);
  const pins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.64 * MM, 0.64 * MM, 8.5 * MM), gold, 40), mx = new THREE.Matrix4();
  for (let i = 0; i < 40; i++) pins.setMatrixAt(i, mx.makeTranslation((8.4 + (i >> 1) * 2.54 - BW / 2) * MM, ((i & 1 ? 53.8 : 51.2) - BH / 2) * MM, 4.2 * MM));
  g.add(pins);
  // Ethernet and two double USB sockets on the right edge
  const socket = (y, colour) => {
    block(17.5, 14, 15.5, steel, 78.5, y);
    for (const z of [4.4, 11.4]) { block(0.4, 12, 5.2, hole, 87.2, y, z, 0.1); block(0.6, 10, 1.6, colour, 87.3, y, z + 0.6, 0.1); }
  };
  socket(27, blue); socket(9, dark);
  block(21, 16, 13.5, steel, 76.5, 45.75); block(0.4, 12, 9, hole, 87, 45.75, 6.6, 0.1);
  // USB-C power, two micro HDMI, audio on the bottom edge
  const mouth = (w, d, x, mat = steel) => { block(w, 7.4, d, mat, x, 2.4); block(w - 1.4, 0.4, d - 1.2, hole, x, -1.35, d / 2, 0.1); };
  mouth(9, 3.2, 11.2); mouth(7, 3, 26); mouth(7, 3, 39.5); block(7, 12, 6, dark, 54, 6);
  const jack = put(new THREE.CylinderGeometry(3 * MM, 3 * MM, 2.6 * MM, 24), dark, 54, -1, 3); jack.castShadow = false;
  // Small components
  const r = rng(11), bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6 * MM, 0.8 * MM, 0.7 * MM), part, 90), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 0, 1), one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < 90; i++) {
    const px = 6 + r() * 60, py = 12 + r() * 34; q.setFromAxisAngle(up, r() < 0.5 ? 0 : Math.PI / 2);
    bits.setMatrixAt(i, mx.compose(new THREE.Vector3((px - BW / 2) * MM, (py - BH / 2) * MM, 0.35 * MM), q, one));
  }
  g.add(bits);
  const led = put(new THREE.SphereGeometry(0.8 * MM, 12, 8), std({ color: 0x0, emissive: 0x4cff7a, emissiveIntensity: 5 }), 3, 47, 0.8);
  led.castShadow = false;
  const at = (x, y, z) => new THREE.Vector3((x - BW / 2) * MM, (y - BH / 2) * MM, z * MM);
  return { group: g, chip, ports: { hdmi: at(26, -1.5, 1.5), power: at(11.2, -1.5, 1.6), usb: at(88, 27, 11.4), audio: at(54, -2.4, 3), chip: at(29.5, 31, 2.4) } };
}
