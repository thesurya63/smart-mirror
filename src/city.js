// The view from the 15th floor: a hazy morning skyline, built from simple towers.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './util.js';

export const STREET = -46; // metres below the apartment floor

export function createCity(textures, sky) {
  const city = new THREE.Group();
  const r = rng(1504);
  const parts = [[], [], []], roofs = [], trees = [];
  const tower = (x, z, w, d, h, kind) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv, n = g.attributes.normal, p = g.attributes.position;
    const shift = Math.floor(r() * 10) / 10;
    for (let i = 0; i < uv.count; i++) {
      const side = Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i);
      uv.setXY(i, side / 32 + shift, Math.abs(n.getY(i)) > 0.5 ? 0.005 : p.getY(i) / 32 + shift);
    }
    g.translate(x, STREET + h / 2, z);
    parts[kind].push(g);
    for (let k = 0; k < 2; k++) { // plant rooms on the roof
      const b = new THREE.BoxGeometry(w * (0.2 + r() * 0.25), 2 + r() * 3, d * (0.2 + r() * 0.25));
      b.translate(x + (r() - 0.5) * w * 0.4, STREET + h + 1, z + (r() - 0.5) * d * 0.4);
      roofs.push(b);
    }
  };
  const block = 46;
  for (let i = 1; i < 26; i++) for (let j = -16; j <= 16; j++) {
    const x = -14 - i * block, z = j * block + 8;
    const far = Math.hypot(i, j);
    if (i === 2 && Math.abs(j) < 3) { // a small park across the road
      for (let k = 0; k < 26; k++) trees.push([x + (r() - 0.5) * 36, z + (r() - 0.5) * 36, 3 + r() * 3]);
      continue;
    }
    const n = r() < 0.45 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const w = (n === 2 ? 14 : 24) + r() * 7, d = 22 + r() * 10;
      // Low near the window, so the apartment looks out over the city; a cluster of tall towers beyond.
      const core = Math.exp(-((far - 11) ** 2) / 30);
      let h = i < 4 ? 14 + r() * 24 : 18 + r() * 38 + core * r() * r() * 170;
      if (far > 18) h *= 0.8;
      tower(x + (n === 2 ? (k - 0.5) * 21 : 0), z + (r() - 0.5) * 5, w, d, h, h > 75 ? (r() < 0.75 ? 0 : 2) : Math.floor(r() * 3));
    }
  }
  const flat = { envMap: sky, envMapIntensity: 0.8 };
  textures.forEach((map, i) => {
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    city.add(new THREE.Mesh(mergeGeometries(parts[i]), new THREE.MeshStandardMaterial({ map, color: [0xd8cfc6, 0xf2e6d8, 0xf0e9df][i], roughness: i ? 0.8 : 0.35, metalness: i ? 0 : 0.2, ...flat })));
  });
  city.add(new THREE.Mesh(mergeGeometries(roofs), new THREE.MeshStandardMaterial({ color: 0x8d8880, roughness: 0.9, ...flat })));
  const canopy = trees.map(([x, z, s]) => {
    const g = new THREE.IcosahedronGeometry(s, 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 1 + 0.22 * Math.sin(p.getX(i) * 2.3 + x) * Math.sin(p.getY(i) * 2.9 + z) * Math.sin(p.getZ(i) * 2.1);
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.85, p.getZ(i) * k);
    }
    g.computeVertexNormals(); g.translate(x, STREET + s * 0.9 + 1.5, z);
    return g;
  });
  city.add(new THREE.Mesh(mergeGeometries(canopy), new THREE.MeshStandardMaterial({ color: 0x40552b, roughness: 1, ...flat })));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), new THREE.MeshStandardMaterial({ color: 0x5b5a58, roughness: 1, ...flat }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(-700, STREET, 0);
  city.add(ground);
  city.traverse((o) => { o.userData.bake = false; });
  return city;
}
