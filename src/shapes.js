// Geometry helpers. Surfaces are finely divided because baked light is stored per vertex.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './util.js';

const seg = (len, step) => Math.max(1, Math.min(160, Math.round(len / step)));

/** Texture coordinates in metres, chosen by each vertex's facing direction. */
export function metres(geo, tile = 1, swap = false) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    let [u, v] = y >= x && y >= z ? [p.getX(i), p.getZ(i)] : x >= z ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    if (swap) [u, v] = [v, u];
    uv[i * 2] = u / tile; uv[i * 2 + 1] = v / tile;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

export const block = (w, h, d, step = 0.1) => new THREE.BoxGeometry(w, h, d, seg(w, step), seg(h, step), seg(d, step));

/** A box with rounded edges and, if puff > 0, gently swollen faces like a filled cushion. */
export function rounded(w, h, d, r, { step = 0.05, puff = 0 } = {}) {
  const K = 4; // extra divisions round each edge
  const n = [w, h, d].map((l) => seg(l - 2 * r, step) + 2 * K);
  const g = new THREE.BoxGeometry(1, 1, 1, ...n);
  const p = g.attributes.position, nor = g.attributes.normal, half = [w / 2, h / 2, d / 2];
  const c = new THREE.Vector3(), q = new THREE.Vector3(), core = new THREE.Vector3();
  const spread = (t, count, hl) => { // grid line to position, packing lines into the rounded edge
    const i = Math.round((t + 0.5) * count);
    if (i < K) return -hl + r * (1 - Math.cos((i / K) * Math.PI / 2 * 0.999)) * 1;
    if (i > count - K) return hl - r * (1 - Math.cos(((count - i) / K) * Math.PI / 2 * 0.999));
    return -hl + r + ((i - K) / (count - 2 * K)) * 2 * (hl - r);
  };
  for (let i = 0; i < p.count; i++) {
    c.set(spread(p.getX(i), n[0], half[0]), spread(p.getY(i), n[1], half[1]), spread(p.getZ(i), n[2], half[2]));
    core.set(THREE.MathUtils.clamp(c.x, r - half[0], half[0] - r), THREE.MathUtils.clamp(c.y, r - half[1], half[1] - r), THREE.MathUtils.clamp(c.z, r - half[2], half[2] - r));
    q.copy(c).sub(core);
    if (q.lengthSq() < 1e-12) q.fromBufferAttribute(nor, i);
    q.normalize();
    const f = (v, k) => Math.max(0, 1 - (v / half[k]) ** 2);
    const swell = puff * (q.x ** 2 * f(c.y, 1) * f(c.z, 2) + q.y ** 2 * f(c.x, 0) * f(c.z, 2) + q.z ** 2 * f(c.x, 0) * f(c.y, 1));
    c.copy(core).addScaledVector(q, r + swell);
    p.setXYZ(i, c.x, c.y, c.z); nor.setXYZ(i, q.x, q.y, q.z);
  }
  return g;
}

/** Scatter cushion: two bulging sheets meeting at a pinched seam. */
export function cushion(size, thick = 0.085, seed = 1) {
  const geo = new THREE.SphereGeometry(1, 72, 48);
  const p = geo.attributes.position, uv = geo.attributes.uv, r = rng(seed);
  const [a1, a2] = [r() * 6, r() * 6];
  for (let i = 0; i < p.count; i++) {
    const [a, b, c] = [p.getX(i), p.getY(i), p.getZ(i)];
    const l = Math.hypot(a, b) || 1, rad = Math.min(1, Math.acos(Math.min(1, Math.abs(c))) / (Math.PI / 2));
    const [ca, sa] = [a / l, b / l];
    const k = rad / (Math.abs(ca) ** 7 + Math.abs(sa) ** 7) ** (1 / 7);
    const [u, v] = [ca * k, sa * k];
    const crease = 0.004 * Math.sin(Math.atan2(v, u) * 9 + a1) * rad ** 3 + 0.006 * Math.sin(u * 3 + v * 2 + a2);
    p.setXYZ(i, (u * size / 2) * (1 - 0.07 * (1 - v * v)), (v * size / 2) * (1 - 0.07 * (1 - u * u)),
      Math.sign(c) * (thick * Math.max(0, 1 - rad ** 2.6) ** 0.62) + crease);
    uv.setXY(i, p.getX(i) / 0.4, p.getY(i) / 0.4);
  }
  geo.computeVertexNormals();
  return geo;
}

/** A full-length sheer curtain, gathered at the top and falling in uneven folds. */
export function curtain(width, height, seed) {
  const geo = new THREE.PlaneGeometry(width, height, 220, 30);
  const p = geo.attributes.position, r = rng(seed), waves = [0, 1, 2, 3].map(() => [r() * 6.3, 0.7 + r() * 0.6]);
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / width + 0.5, hang = 0.5 - p.getY(i) / height;
    const w = Math.PI * 2 * width * 9;
    const z = Math.sin(u * w + waves[0][0] + Math.sin(u * 9 + waves[1][0]) * 1.1) * (0.03 + 0.018 * hang)
      + Math.sin(u * w * 0.37 + waves[2][0] + hang * 0.7) * 0.03 * hang + Math.sin(u * w * 2.1 + waves[3][0]) * 0.006;
    p.setXYZ(i, p.getX(i) * (1 + 0.05 * hang), p.getY(i), z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** White and blush tulips. Returns one merged mesh with colour painted along each petal. */
export function tulips() {
  const r = rng(42), out = [];
  const paint = (g, fn) => {
    const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { fn(c, i); c.toArray(col, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  const NU = 12, NV = 16;
  const petal = (seed) => {
    const g = new THREE.PlaneGeometry(1, 1, NU, NV), p = g.attributes.position, q = rng(seed), k = q() * 6;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2, v = p.getY(i) + 0.5;
      const w = 0.0215 * Math.sin(Math.PI * (0.1 + 0.87 * v ** 0.85)) ** 0.7;
      const out = 0.0235 * Math.sin(Math.PI * (0.07 + 0.74 * v)) + 0.0012 * Math.sin(v * 7 + k) * u;
      p.setXYZ(i, u * w, v * 0.06 - u * u * 0.004 * v, out - u * u * w * 0.62 + 0.0009 * Math.cos(u * 4 + k));
    }
    g.computeVertexNormals();
    return g;
  };
  const tints = [['#f7efe6', '#f4dcd2'], ['#f3c9bd', '#e79f95'], ['#fbf6ee', '#efe3c8'], ['#efb3a6', '#d9817c']].map((t) => t.map((h) => new THREE.Color(h)));
  const green = new THREE.Color('#9fb070'), stemA = new THREE.Color('#5f7f3c'), stemB = new THREE.Color('#86a35a');
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4 + r() * 0.5, lean = 0.02 + 0.15 * Math.sqrt(i / 15) * (0.75 + r() * 0.5), len = 0.27 - lean * 0.62 + r() * 0.05;
    const tip = new THREE.Vector3(Math.cos(a) * lean, len, Math.sin(a) * lean);
    const bend = 0.35 + r() * 0.4;
    const curve = new THREE.CubicBezierCurve3(new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(tip.x * 0.1, len * 0.4, tip.z * 0.1),
      new THREE.Vector3(tip.x * bend, len * 0.85, tip.z * bend), tip);
    const stem = new THREE.TubeGeometry(curve, 18, 0.0031, 8);
    out.push(paint(stem, (c) => c.copy(stemA).lerp(stemB, 0.5)));
    const m = new THREE.Matrix4().compose(tip, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), curve.getTangent(1)), new THREE.Vector3().setScalar(0.85 + r() * 0.35));
    const [c0, c1] = tints[i % 4], open = r() * 0.2 - 0.03;
    for (let k = 0; k < 6; k++) {
      const g = petal(i * 10 + k), inner = k % 2;
      const uvY = Array.from({ length: g.attributes.uv.count }, (_, j) => [g.attributes.uv.getX(j) * 2 - 1, g.attributes.uv.getY(j)]);
      paint(g, (c, j) => {
        const [u, v] = uvY[j];
        c.copy(c0).lerp(c1, THREE.MathUtils.clamp((1 - Math.abs(u)) * 0.8 * v + 0.12 * Math.sin(u * 23), 0, 1)).lerp(green, Math.max(0, 1 - v * 3.2) * 0.75);
      });
      g.rotateX(open + inner * 0.07 + r() * 0.05); g.scale(inner ? 0.95 : 1.03, inner ? 1.03 : 1, inner ? 0.95 : 1.03);
      g.rotateY((k * Math.PI) / 3 + r() * 0.12); g.applyMatrix4(m);
      out.push(g);
    }
    if (i % 2 === 0) {
      const g = new THREE.PlaneGeometry(1, 1, 6, 18), p = g.attributes.position, L = 0.17 + r() * 0.08, droop = 0.05 + r() * 0.07;
      for (let j = 0; j < p.count; j++) {
        const u = p.getX(j) * 2, v = p.getY(j) + 0.5;
        p.setXYZ(j, u * 0.016 * Math.sin(Math.PI * (0.16 + 0.83 * v)) ** 0.8, -0.04 + v * L - v * v * droop, 0.012 + v * v * 0.12 + u * u * 0.007);
      }
      g.computeVertexNormals(); g.rotateY(a + 0.9);
      const uv = g.attributes.uv;
      paint(g, (c, j) => c.copy(stemA).lerp(stemB, 0.3 + 0.4 * uv.getY(j) + 0.15 * Math.sin(uv.getX(j) * 40)));
      out.push(g);
    }
  }
  return mergeGeometries(out);
}
