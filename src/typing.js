// What he types at the Mac, and when each key goes down. The fingers, the keys and the Mac's screen all read this.
import { rng, smooth } from './util.js';

const TEXT = 'december summary. revenue is up 8 percent on november, costs are nearly flat, and profit is the best this year. cash is healthy too.';
const PITCH = 0.019, HOME = { L: ['f', 'd', 's', 'a'], R: ['j', 'k', 'l', ';'] };
const FINGERS = { L: ['frvtgb45', 'dec3', 'swx2', 'aqz1'], R: ['jumyhn67', 'ki,8', 'lo.9', ';p/0'] };

/** Key caps, back row first: [label, width in key units]. Positions are metres from the middle of the keyboard. */
const ROWS = [
  [['esc', 1.5], ...Array.from({ length: 12 }, (_, i) => [`F${i + 1}`, 1]), ['', 1]],
  [...'`1234567890-='].map((k) => [k, 1]).concat([['delete', 1.5]]),
  [['tab', 1.5], ...[...'qwertyuiop[]\\'].map((k) => [k, 1])],
  [['caps lock', 1.75], ...[..."asdfghjkl;'"].map((k) => [k, 1]), ['return', 1.75]],
  [['shift', 2.25], ...[...'zxcvbnm,./'].map((k) => [k, 1]), ['shift', 2.25]],
  [['fn', 1], ['control', 1], ['option', 1], ['command', 1.25], [' ', 5], ['command', 1.25], ['option', 1], ['\u2190', 1], ['\u2195', 1], ['\u2192', 1]],
];
export const KEYBOARD = { w: 0.286, d: 0.124, top: 0.0057 };
export const KEYS = ROWS.flatMap((row, j) => {
  const unit = (14.5 * PITCH) / row.reduce((a, [, w]) => a + w, 0);
  let x = -14.5 * PITCH / 2;
  return row.map(([label, w]) => { const k = { label, x: x + w * unit / 2, z: -0.0495 + j * PITCH + (j ? 0 : 0.0025), w: w * unit - 0.0024, d: j ? 0.0166 : 0.0112 }; x += w * unit; return k; });
});
const keyOf = (c) => KEYS.findIndex((k) => k.label === c), SPACE = keyOf(' ');

export function createTyping(timeline) {
  const { sit, stand } = timeline.cues, r = rng(77), strokes = [];
  const speaking = timeline.scenes.flatMap((s) => s.lines).filter((l) => l.speaker === 'person').map((l) => [l.start - 0.3, l.end + 0.25]);
  let t = sit + 0.35;
  for (const c of TEXT) {
    t += 0.115 + r() * 0.075 + (c === ' ' ? 0.02 : 0) + (r() < 0.06 ? 0.3 : 0) + (strokes.at(-1)?.c === '.' ? 0.5 : 0);
    const talk = speaking.find(([a, b]) => t > a && t < b); if (talk) t = talk[1] + r() * 0.15;
    if (t > stand - 0.4) break;
    const side = c === ' ' ? 'R' : FINGERS.L.some((f) => f.includes(c)) ? 'L' : 'R';
    strokes.push({ t, c, key: keyOf(c), side, finger: c === ' ' ? 4 : FINGERS[side].findIndex((f) => f.includes(c)) });
  }
  const own = (side, i) => strokes.filter((s) => s.side === side && s.finger === i);
  const tracks = Object.fromEntries(['L', 'R'].map((side) => [side, [0, 1, 2, 3, 4].map((i) => {
    const h = i === 4 ? { x: side === 'L' ? -0.036 : 0.022, z: KEYS[SPACE].z + 0.003 } : KEYS[keyOf(HOME[side][i])];
    return { x: h.x, z: h.z, hits: own(side, i) };
  })]));
  const down = (dt) => smooth((dt + 0.045) / 0.045) * (1 - smooth((dt - 0.045) / 0.05)); // how far a key is pressed

  return {
    strokes: strokes.map((s) => ({ t: s.t, key: s.c })),   // for the typing sounds
    typed: (now) => TEXT.slice(0, strokes.filter((s) => s.t <= now).length),
    /** Where a fingertip is, from the middle of the keyboard: x, z and height over the key tops. 4 is the thumb. */
    finger(side, i, now) {
      const f = tracks[side][i], last = f.hits.findLast((s) => s.t <= now), next = f.hits.find((s) => s.t > now);
      let a = last ? 1 - smooth((now - last.t - 0.06) / 0.17) : 0, b = next ? smooth((now - next.t + 0.17) / 0.14) : 0;
      if (a + b > 1) { const s = a + b; a /= s; b /= s; }
      const spot = (s) => i === 4 ? f : KEYS[s.key], p = { x: f.x, z: f.z };
      if (last) { p.x += a * (spot(last).x - f.x); p.z += a * (spot(last).z - f.z); }
      if (next) { p.x += b * (spot(next).x - f.x); p.z += b * (spot(next).z - f.z); }
      const press = Math.max(last ? down(now - last.t) : 0, next ? down(now - next.t) : 0), lift = Math.max(a, b);
      return { ...p, y: (0.0025 + 0.007 * lift) * (1 - press) - 0.0016 * press };
    },
    pressed(now) { const m = new Map(); for (const s of strokes) if (Math.abs(now - s.t) < 0.1) m.set(s.key, Math.max(m.get(s.key) ?? 0, down(now - s.t))); return m; },
  };
}

/** Moves the key caps (and their letters) of the keyboard in the room. */
export function createKeyPresses(scene, typing) {
  const parts = ['keycaps', 'keyletters'].map((n) => scene.getObjectByName(n)).map((m) => ({ p: m.geometry.attributes.position, per: m.userData.starts, y: m.geometry.attributes.position.array.slice() }));
  let moved = [];
  return (t) => {
    const now = typing.pressed(t);
    for (const { p, per, y } of parts) {
      for (const k of new Set([...moved, ...now.keys()])) for (let i = per[k]; i < per[k + 1]; i++) p.setY(i, y[i * 3 + 1] - 0.0016 * (now.get(k) ?? 0));
      p.needsUpdate = true;
    }
    moved = [...now.keys()];
  };
}
