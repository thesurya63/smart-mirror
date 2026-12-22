import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { metreUV } from './util.js';

export const MIRROR = { x: 0.85, y: 1.25, width: 0.86, height: 1.9 };

/** Step 1: the frame and dark glass only. Step 2 adds the real reflection and the display. */
export function createMirror(wood, wallZ) {
  const g = new THREE.Group();
  const { width: w, height: h } = MIRROR;
  const b = 0.045, d = 0.05;
  const bar = (bw, bh, x, y) => {
    const m = new THREE.Mesh(metreUV(new RoundedBoxGeometry(bw, bh, d, 3, 0.008), 0.6, bh > bw), wood);
    m.position.set(x, y, 0);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  };
  bar(b, h, -w / 2 + b / 2, 0); bar(b, h, w / 2 - b / 2, 0);
  bar(w - 2 * b, b, 0, h / 2 - b / 2); bar(w - 2 * b, b, 0, -h / 2 + b / 2);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 2 * b, h - 2 * b),
    new THREE.MeshStandardMaterial({ color: 0x9aa3a8, metalness: 1, roughness: 0.04 }),
  );
  g.add(glass);
  g.position.set(MIRROR.x, MIRROR.y, wallZ + d / 2 + 0.002);
  return g;
}
