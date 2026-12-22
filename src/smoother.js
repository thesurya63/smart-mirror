// Rounds off a simple character model: every triangle becomes four, and the new points follow the curve
// that the surface normals describe, so sleeves, fingers and face lose their straight edges.
import * as THREE from 'three';

export function smoother(geo, levels = 1) {
  const names = Object.keys(geo.attributes);
  // Leave out face shapes that never move this part
  const morphs = (geo.morphAttributes.position ?? []), live = morphs.some((m) => { for (let i = 0; i < m.count * 3; i++) if (Math.abs(m.getComponent(Math.floor(i / 3), i % 3)) > 1e-6) return true; return false; });
  const read = (a) => { const out = []; for (let i = 0; i < a.count; i++) { const v = []; for (let k = 0; k < a.itemSize; k++) v.push(a.getComponent(i, k)); out.push(v); } return out; };
  const data = Object.fromEntries(names.map((n) => [n, read(geo.attributes[n])])), shapes = live ? morphs.map(read) : [];
  let tri = [...geo.index.array];
  const mix = (a, b) => a.map((x, k) => (x + b[k]) / 2), unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  for (let level = 0; level < levels; level++) {
    const P = data.position, N = data.normal, sums = new Map(), id = (v) => v.map((x) => Math.round(x * 2e5)).join();
    P.forEach((p, i) => { const k = id(p), s = sums.get(k) ?? [0, 0, 0]; N[i].forEach((x, j) => { s[j] += x; }); sums.set(k, s); });
    const shared = P.map((p) => unit(sums.get(id(p)))), mids = new Map(), next = [];
    const mid = (a, b) => {
      const k = a < b ? `${a},${b}` : `${b},${a}`; if (mids.has(k)) return mids.get(k);
      const p = P[a], q = P[b], d = q.map((x, j) => x - p[j]), wa = d.reduce((s, x, j) => s + x * shared[a][j], 0), wb = -d.reduce((s, x, j) => s + x * shared[b][j], 0), i = P.length;
      const at = p.map((x, j) => (x + q[j]) / 2 - (wa * shared[a][j] + wb * shared[b][j]) / 8);
      for (const n of names) {
        if (n === 'skinIndex' || n === 'skinWeight') continue;
        data[n].push(n === 'position' ? at : n === 'normal' ? unit(mix(N[a], N[b])) : mix(data[n][a], data[n][b]));
      }
      const w = new Map(); for (const v of [a, b]) data.skinIndex[v].forEach((s, j) => w.set(s, (w.get(s) ?? 0) + data.skinWeight[v][j] / 2));
      const top = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((s, x) => s + x[1], 0) || 1; while (top.length < 4) top.push([0, 0]);
      data.skinIndex.push(top.map((x) => x[0])); data.skinWeight.push(top.map((x) => x[1] / sum));
      for (const s of shapes) s.push(mix(s[a], s[b]));
      mids.set(k, i); return i;
    };
    for (let i = 0; i < tri.length; i += 3) { const [a, b, c] = tri.slice(i, i + 3), [x, y, z] = [mid(a, b), mid(b, c), mid(c, a)]; next.push(a, x, z, x, b, y, z, y, c, x, y, z); }
    tri = next;
  }
  const out = new THREE.BufferGeometry(); out.setIndex(tri);
  for (const n of names) { const size = geo.attributes[n].itemSize, flat = data[n].flat(); out.setAttribute(n, n === 'skinIndex' ? new THREE.Uint16BufferAttribute(flat, size) : new THREE.Float32BufferAttribute(flat, size)); }
  if (live) { out.morphAttributes.position = shapes.map((s, i) => Object.assign(new THREE.Float32BufferAttribute(s.flat(), 3), { name: morphs[i].name })); out.morphTargetsRelative = geo.morphTargetsRelative; }
  return out;
}
