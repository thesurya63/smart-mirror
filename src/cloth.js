// The dusting cloth: a real sheet of fabric, worked out once at the start and stored, so film time can still jump anywhere.
import * as THREE from 'three';
import { rng } from './util.js';

const N = 30, SIZE = 0.27, GAP = SIZE / (N - 1), THICK = 0.0016, RATE = 30, SUB = 6;   // points per side, metres, stored frames and steps per frame
const LIE = 0.003;                                                                     // height of the lowest layer over the wood

/** The cloth lies on shelves whose front edge is at z = edge, between walls [left, right]. Below the shelf in use counts as solid. */
export function createCloth({ centre, edge, walls }) {
  const count = N * N, id = (i, j) => j * N + i, r = rng(5);
  // Threads along both directions, across the squares, and over two squares so that it resists folding a little
  const links = [];
  const link = (a, b, rest, soft) => links.push([a, b, rest, soft]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (i + 1 < N) link(id(i, j), id(i + 1, j), GAP, 1); if (j + 1 < N) link(id(i, j), id(i, j + 1), GAP, 1);
    if (i + 1 < N && j + 1 < N) { link(id(i, j), id(i + 1, j + 1), GAP * Math.SQRT2, 0.35); link(id(i + 1, j), id(i, j + 1), GAP * Math.SQRT2, 0.35); }
    if (i + 2 < N) link(id(i, j), id(i + 2, j), GAP * 2, 0.06); if (j + 2 < N) link(id(i, j), id(i, j + 2), GAP * 2, 0.06);
  }
  const A = Int32Array.from(links, (l) => l[0]), Bb = Int32Array.from(links, (l) => l[1]), rest = Float32Array.from(links, (l) => l[2]), soft = Float32Array.from(links, (l) => l[3]);
  const p = new Float32Array(count * 3), old = new Float32Array(count * 3), pinned = new Uint8Array(count);
  // It was dropped there: a little pushed together and turned, so it lies in soft folds
  const turn = 0.35, c = Math.cos(turn), s = Math.sin(turn);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i - (N - 1) / 2) * GAP * 0.84, z = (j - (N - 1) / 2) * GAP * 0.88, k = id(i, j) * 3;
    p[k] = centre.x + x * c - z * s; p[k + 2] = centre.z + x * s + z * c;
    p[k + 1] = centre.y + 0.016 + 0.009 * Math.sin(x * 62 + 1.6 * Math.sin(z * 24)) + 0.006 * Math.sin(z * 47 + x * 30 + 1) + 0.001 * r();
  }
  old.set(p);

  /** One small step. shapes: [ax ay az bx by bz radius] rods for the bones of the hand; holds: where the held points must be. */
  function step(dt, shapes, holds) {
    const keep = 1 - 1.6 * dt, fall = -9.8 * dt * dt;
    for (let n = 0; n < count; n++) { const k = n * 3; if (pinned[n]) continue;
      for (let a = 0; a < 3; a++) { const v = Math.max(-0.02, Math.min(0.02, (p[k + a] - old[k + a]) * keep)); old[k + a] = p[k + a]; p[k + a] += v; } p[k + 1] += fall; }
    if (holds) for (const [n, x, y, z] of holds) { p[n * 3] = old[n * 3] = x; p[n * 3 + 1] = old[n * 3 + 1] = y; p[n * 3 + 2] = old[n * 3 + 2] = z; }
    for (let round = 0; round < 4; round++) {
      for (let l = 0; l < A.length; l++) {
        const a = A[l] * 3, b = Bb[l] * 3, wa = pinned[A[l]] ? 0 : 1, wb = pinned[Bb[l]] ? 0 : 1; if (wa + wb === 0) continue;
        const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = Math.sqrt(x * x + y * y + z * z) + 1e-9;
        const f = ((d - rest[l]) / d) * (d < rest[l] ? 0.45 : 0.95) * soft[l] / (wa + wb);
        p[a] += x * f * wa; p[a + 1] += y * f * wa; p[a + 2] += z * f * wa; p[b] -= x * f * wb; p[b + 1] -= y * f * wb; p[b + 2] -= z * f * wb;
      }
      if (round % 2 === 0) collide(shapes);
    }
  }
  let level = centre.y;
  function collide(shapes) {
    const box = shapes.reduce((m, q) => { for (let a = 0; a < 3; a++) { m[a] = Math.min(m[a], q[a], q[a + 3]); m[a + 3] = Math.max(m[a + 3], q[a], q[a + 3]); } return m; }, [9, 9, 9, -9, -9, -9]), far = 0.02;
    for (let n = 0; n < count; n++) { if (pinned[n]) continue; const k = n * 3;
      const near = p[k] > box[0] - far && p[k] < box[3] + far && p[k + 1] > box[1] - far && p[k + 1] < box[4] + far && p[k + 2] > box[2] - far && p[k + 2] < box[5] + far;
      if (near) for (const q of shapes) {
        const ux = q[3] - q[0], uy = q[4] - q[1], uz = q[5] - q[2], px = p[k] - q[0], py = p[k + 1] - q[1], pz = p[k + 2] - q[2];
        const m = Math.max(0, Math.min(1, (px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz + 1e-9)));
        const x = px - ux * m, y = py - uy * m, z = pz - uz * m, d2 = x * x + y * y + z * z, need = q[6] + LIE;
        if (d2 < need * need) { const d = Math.sqrt(d2) + 1e-6, f = need / d - 1; p[k] += x * f; p[k + 1] += y * f; p[k + 2] += z * f; }
      }
      if (p[k] < walls[0]) p[k] = walls[0]; else if (p[k] > walls[1]) p[k] = walls[1];
      const deep = level + LIE - p[k + 1];
      if (p[k + 2] < edge && deep > 0) {
        if (deep > 0.014 && p[k + 2] > edge - 0.12) { p[k + 2] = Math.min(edge, p[k + 2] + 0.006); continue; }   // hangs in front of the edge
        p[k + 1] = level + LIE; const g = 0.3;                       // wood holds it back
        p[k] += (old[k] - p[k]) * g; p[k + 2] += (old[k + 2] - p[k + 2]) * g;
      }
    }
  }

  const frames = []; let start = 0;
  const store = () => frames.push(p.slice());
  /**
   * Plays the whole job through once. hand(t) gives the rods and the bones' matrices at time t;
   * grab and letGo are when the fingers close on it and leave it.
   */
  function simulate(from, to, grab, letGo, hand) {
    for (let i = 0; i < 170; i++) step(1 / 300, [], null);
    for (let n = 0; n < p.length; n++) old[n] = p[n];
    start = from; store();
    let before = hand(from), held = null; const v = new THREE.Vector3(), w = new THREE.Vector3();
    for (let f = 1; from + f / RATE <= to; f++) {
      const t = from + f / RATE, now = hand(t); level = now.level;
      if (!held && t >= grab && t < letGo) { // everything pressed under the hand is held by the nearest bone
        held = [];
        for (let n = 0; n < count; n++) {
          let best = 9, bone = 0;
          now.rods.forEach((q, i) => { v.set(q[3] - q[0], 0, q[5] - q[2]); w.set(p[n * 3] - q[0], 0, p[n * 3 + 2] - q[2]); const m = Math.max(0, Math.min(1, w.dot(v) / (v.lengthSq() + 1e-9))), d = w.addScaledVector(v, -m).length() - q[6]; if (q[7] !== undefined && d < best) { best = d; bone = q[7]; } });
          if (best < 0.001) { pinned[n] = 1; held.push([n, bone, new THREE.Vector3(p[n * 3], p[n * 3 + 1], p[n * 3 + 2]).applyMatrix4(now.bones[bone].clone().invert())]); }
        }
      }
      if (held && t >= letGo) { held = null; pinned.fill(0); }
      const a = held?.map(([n, b, q]) => [n, q.clone().applyMatrix4(before.bones[b]), q.clone().applyMatrix4(now.bones[b])]);
      for (let k = 1; k <= SUB; k++) {
        const u = k / SUB;
        step(1 / (RATE * SUB), t < to ? now.rods.map((q, i) => q.map((x, m) => m < 6 ? before.rods[i][m] + (x - before.rods[i][m]) * u : x)) : [], a?.map(([n, x, y]) => { v.lerpVectors(x, y, u); return [n, v.x, v.y, v.z]; }));
      }
      before = now; store();
    }
  }

  // ---- What is drawn: two faces with a real edge between them
  const index = [], uv = new Float32Array(count * 4), shown = new Float32Array(count * 6), ring = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (const side of [0, 1]) uv.set([i / (N - 1), j / (N - 1)], (id(i, j) + side * count) * 2);
  for (let j = 0; j + 1 < N; j++) for (let i = 0; i + 1 < N; i++) { const a = id(i, j), b = id(i + 1, j), d = id(i, j + 1), e = id(i + 1, j + 1); index.push(a, d, b, b, d, e, a + count, b + count, d + count, b + count, e + count, d + count); }
  for (let i = 0; i < N - 1; i++) ring.push(id(i, 0)); for (let j = 0; j < N - 1; j++) ring.push(id(N - 1, j)); for (let i = N - 1; i > 0; i--) ring.push(id(i, N - 1)); for (let j = N - 1; j > 0; j--) ring.push(id(0, j));
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; index.push(a, b, b + count, a, b + count, a + count); });
  const geometry = new THREE.BufferGeometry(); geometry.setIndex(index);
  geometry.setAttribute('position', new THREE.BufferAttribute(shown, 3)); geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 6), 3)); geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const mesh = new THREE.Mesh(geometry, fabric()); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.userData.bake = false;

  let last = -1;
  function update(t) {
    const x = Math.max(0, Math.min(frames.length - 1, (t - start) * RATE)); if (x === last) return; last = x;
    const i = Math.min(Math.floor(x), Math.max(0, frames.length - 2)), a = frames[i], b = frames[i + 1] ?? a, u = x - i, q = new Float32Array(count * 3), normal = geometry.attributes.normal.array;
    for (let n = 0; n < q.length; n++) q[n] = a[n] + (b[n] - a[n]) * u;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const l = id(Math.max(0, i - 1), j) * 3, m = id(Math.min(N - 1, i + 1), j) * 3, o = id(i, Math.max(0, j - 1)) * 3, w = id(i, Math.min(N - 1, j + 1)) * 3, k = id(i, j) * 3, e = k + count * 3;
      const ax = q[m] - q[l], ay = q[m + 1] - q[l + 1], az = q[m + 2] - q[l + 2], bx = q[w] - q[o], by = q[w + 1] - q[o + 1], bz = q[w + 2] - q[o + 2];
      let nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax; const d = Math.hypot(nx, ny, nz) || 1; nx /= d; ny /= d; nz /= d;
      normal[k] = nx; normal[k + 1] = ny; normal[k + 2] = nz; normal[e] = -nx; normal[e + 1] = -ny; normal[e + 2] = -nz;
      const h = THICK / 2; shown[k] = q[k] + nx * h; shown[k + 1] = q[k + 1] + ny * h; shown[k + 2] = q[k + 2] + nz * h; shown[e] = q[k] - nx * h; shown[e + 1] = q[k + 1] - ny * h; shown[e + 2] = q[k + 2] - nz * h;
    }
    geometry.attributes.position.needsUpdate = geometry.attributes.normal.needsUpdate = true;
  }
  return { mesh, simulate, update };
}

/** Soft waffle-weave cotton with a stitched hem and two woven stripes. */
function fabric() {
  const S = 1024, canvas = () => Object.assign(document.createElement('canvas'), { width: S, height: S }), r = rng(8);
  const colour = canvas(), bump = canvas(), c = colour.getContext('2d'), b = bump.getContext('2d');
  c.fillStyle = '#8db9d0'; c.fillRect(0, 0, S, S); b.fillStyle = '#808080'; b.fillRect(0, 0, S, S);
  const cell = S / 44;
  for (let j = 0; j < 44; j++) for (let i = 0; i < 44; i++) {
    const g = b.createRadialGradient((i + 0.5) * cell, (j + 0.5) * cell, 1, (i + 0.5) * cell, (j + 0.5) * cell, cell * 0.68); g.addColorStop(0, '#383838'); g.addColorStop(1, '#c8c8c8'); b.fillStyle = g; b.fillRect(i * cell, j * cell, cell, cell);
    const d = c.createRadialGradient((i + 0.5) * cell, (j + 0.5) * cell, 1, (i + 0.5) * cell, (j + 0.5) * cell, cell * 0.68); d.addColorStop(0, 'rgba(30,42,52,.26)'); d.addColorStop(1, 'rgba(30,42,52,0)'); c.fillStyle = d; c.fillRect(i * cell, j * cell, cell, cell);
  }
  c.fillStyle = 'rgba(240,238,230,.8)'; for (const y of [0.1, 0.135]) { c.fillRect(0, y * S, S, 0.014 * S); c.fillRect(0, (1 - y - 0.014) * S, S, 0.014 * S); }
  const hem = 0.03 * S; for (const [x, y, w, h] of [[0, 0, S, hem], [0, S - hem, S, hem], [0, 0, hem, S], [S - hem, 0, hem, S]]) { c.fillStyle = '#6f9db6'; c.fillRect(x, y, w, h); b.fillStyle = '#d0d0d0'; b.fillRect(x, y, w, h); }
  c.strokeStyle = 'rgba(235,235,228,.75)'; c.lineWidth = 2; c.setLineDash([9, 6]); c.strokeRect(hem * 0.8, hem * 0.8, S - hem * 1.6, S - hem * 1.6);
  for (let i = 0; i < 17000; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '20,30,40'},.07)`; c.fillRect(r() * S, r() * S, 1 + r() * 5, 1); }
  const map = new THREE.CanvasTexture(colour); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const bumpMap = new THREE.CanvasTexture(bump); bumpMap.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 1.1, roughness: 1 });
}
