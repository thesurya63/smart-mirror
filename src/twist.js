// Arms that turn like real ones. When a hand rolls over, the turn is spread along the forearm (and along the
// upper arm from the shoulder) by extra bones, instead of wringing the sleeve at a single joint.
import * as THREE from 'three';

const PARTS = 4, X = new THREE.Vector3(1, 0, 0), Q = THREE.Quaternion;
const rollOf = (q) => { const a = 2 * Math.atan2(q.x, q.w); return Math.atan2(Math.sin(a), Math.cos(a)); };

export function addTwist(meshes, chains) {
  const old = meshes[0].skeleton, bones = [...old.bones], inverses = old.boneInverses.map((m) => m.clone());
  const index = (b) => bones.indexOf(b), bindLocal = (b, parent) => new Q().setFromRotationMatrix(inverses[index(parent)].clone().multiply(inverses[index(b)].clone().invert()).extractRotation(inverses[index(parent)].clone().multiply(inverses[index(b)].clone().invert())));
  const jobs = [], splits = new Map();
  const extra = (bone, name) => { const t = new THREE.Bone(); t.name = name; bone.add(t); bones.push(t); inverses.push(inverses[index(bone)].clone()); return t; };
  for (const { upper, fore, hand } of chains) {
    // Forearm: no roll at the elbow, all of the hand's roll at the wrist
    const f = [fore, ...Array.from({ length: PARTS }, (_, i) => extra(fore, `${fore.name}_twist${i}`))];
    splits.set(index(fore), { parts: f.map(index), length: hand.position.x, inverse: inverses[index(fore)] });
    const handBind = bindLocal(hand, fore).invert();
    jobs.push(() => { const r = rollOf(hand.quaternion.clone().multiply(handBind)); for (let i = 1; i <= PARTS; i++) f[i].quaternion.setFromAxisAngle(X, r * i / PARTS); });
    // Upper arm: no roll at the shoulder, all of it at the elbow
    const u = [...Array.from({ length: PARTS }, (_, i) => extra(upper, `${upper.name}_twist${i}`)), upper];
    splits.set(index(upper), { parts: u.map(index), length: fore.position.x, inverse: inverses[index(upper)] });
    const upperBind = bindLocal(upper, upper.parent).invert();
    jobs.push(() => { const r = rollOf(upperBind.clone().multiply(upper.quaternion)); for (let i = 0; i < PARTS; i++) u[i].quaternion.setFromAxisAngle(X, r * (i / PARTS - 1)); });
  }
  const p = new THREE.Vector3(), skeleton = new THREE.Skeleton(bones, inverses);
  for (const m of meshes) {
    const g = m.geometry, { position, skinIndex, skinWeight } = g.attributes, n = position.count, I = new Uint16Array(n * 4), W = new Float32Array(n * 4);
    for (let v = 0; v < n; v++) {
      const w = new Map(), put = (b, x) => x > 0 && w.set(b, (w.get(b) ?? 0) + x);
      for (let k = 0; k < 4; k++) {
        const b = skinIndex.getComponent(v, k), x = skinWeight.getComponent(v, k), s = splits.get(b);
        if (!s) { put(b, x); continue; }
        const at = THREE.MathUtils.clamp(p.fromBufferAttribute(position, v).applyMatrix4(m.bindMatrix).applyMatrix4(s.inverse).x / s.length, 0, 1) * PARTS, lo = Math.min(PARTS - 1, Math.floor(at));
        put(s.parts[lo], x * (1 - at + lo)); put(s.parts[lo + 1], x * (at - lo));
      }
      const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, [, x]) => a + x, 0) || 1;
      top.forEach(([b, x], k) => { I[v * 4 + k] = b; W[v * 4 + k] = x / sum; });
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
    m.bind(skeleton, m.bindMatrix);
  }
  return () => jobs.forEach((j) => j());
}
