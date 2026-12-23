// His face while he talks and listens. The mouth follows the sounds measured in the recorded voice (voice.json).
import voice from './voice.json';
import { rng, smooth } from './util.js';

const VISEMES = ['Sil', 'PP', 'FF', 'TH', 'DD', 'KK', 'CH', 'SS', 'nn', 'RR', 'aa', 'E', 'I', 'O', 'U'];
// Sound -> mouth shape, how strongly it is made, how far the jaw drops
const SOUNDS = {
  P: ['PP', 1, 0], B: ['PP', 1, 0], M: ['PP', 1, 0], F: ['FF', 0.9, 0], V: ['FF', 0.8, 0], TH: ['TH', 0.7, 0.06], DH: ['TH', 0.55, 0.05],
  T: ['DD', 0.45, 0.03], D: ['DD', 0.45, 0.04], N: ['nn', 0.45, 0.04], L: ['nn', 0.55, 0.08], K: ['KK', 0.4, 0.06], G: ['KK', 0.4, 0.06], NG: ['KK', 0.35, 0.05], HH: ['E', 0.2, 0.08],
  CH: ['CH', 0.7, 0.03], JH: ['CH', 0.7, 0.03], SH: ['CH', 0.75, 0.02], ZH: ['CH', 0.7, 0.02], S: ['SS', 0.5, 0], Z: ['SS', 0.5, 0], R: ['RR', 0.6, 0.05], ER: ['RR', 0.65, 0.09],
  W: ['U', 0.8, 0.03], Y: ['I', 0.45, 0.03], AA: ['aa', 0.6, 0.2], AE: ['aa', 0.55, 0.18], AH: ['aa', 0.4, 0.12], AY: ['aa', 0.55, 0.17], AW: ['aa', 0.55, 0.17],
  EH: ['E', 0.5, 0.12], EY: ['E', 0.55, 0.1], IH: ['I', 0.42, 0.07], IY: ['I', 0.55, 0.05], AO: ['O', 0.6, 0.15], OW: ['O', 0.7, 0.12], OY: ['O', 0.65, 0.13], UH: ['U', 0.5, 0.07], UW: ['U', 0.75, 0.05],
};
const rise = (x) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

export function createSpeechFace(timeline, attention, during) {
  const lines = timeline.scenes.flatMap((s) => s.lines), mine = lines.filter((l) => l.speaker === 'person');
  const sounds = mine.flatMap((l) => voice[l.id].sounds.map(([p, a, b]) => ({ p, a: l.start + a, b: l.start + b })));
  const beats = mine.flatMap((l) => voice[l.id].beats.map((b) => l.start + b));

  // He reacts to an answer: a smile and lifted brows as it ends, a small nod on his first word
  const reacts = mine.filter((l) => lines[lines.indexOf(l) - 1]?.speaker === 'mirror').map((l) => l.start);
  // The mirror wishes him luck: a wide smile that stays until he has turned to go
  const wish = lines.at(-2), glad = (t) => smooth((t - wish.start - 0.5) / 0.9) * (1 - 0.6 * smooth((t - lines.at(-1).end - 1) / 1.5));
  const react = (t) => reacts.reduce((m, s) => Math.max(m, smooth((t - s + 0.45) / 0.5) * (1 - smooth((t - s - 0.7) / 1.1))), 0);

  // Blinks now and then, and usually at the start of a turn of the head
  const r = rng(24), blinks = attention.turns.map((t) => t + 0.12);
  for (let b = 1.2; b < timeline.duration; b += 2.2 + r() * 3.4) if (blinks.every((x) => Math.abs(x - b) > 1.1)) blinks.push(b);

  function update(t, shape) {
    for (const k in shape) shape[k] = 0;
    // Neighbouring sounds overlap, so the mouth glides from one shape to the next instead of flapping
    let jaw = 0, lips = 0, total = 0;
    for (const s of sounds) {
      if (t < s.a - 0.12 || t > s.b + 0.14 || !SOUNDS[s.p]) continue;
      const [v, much, open] = SOUNDS[s.p], w = rise((t - s.a + 0.09) / 0.11) * (1 - rise((t - s.b + 0.02) / 0.12));
      shape[v] = Math.max(shape[v] ?? 0, w * much); jaw = Math.max(jaw, w * open); total += w * much;
      if (v === 'PP' || v === 'FF') lips = Math.max(lips, rise((t - s.a + 0.05) / 0.06) * (1 - rise((t - s.b) / 0.06)));
    }
    const share = 0.68 / Math.max(1, total);
    for (const v of VISEMES) if (shape[v]) shape[v] *= v === 'PP' || v === 'FF' ? 0.85 : share * (1 - 0.85 * lips);  // lips really close on m, b and p
    shape.JawOpen = jaw * (1 - 0.9 * lips) * 0.45;

    const blink = blinks.reduce((m, b) => Math.max(m, rise((t - b + 0.08) / 0.08) * (1 - rise((t - b - 0.03) / 0.17))), 0);
    shape.BlinkLeft = shape.BlinkRight = blink;
    const talk = during('person', t), listen = during('mirror', t);
    shape.SmileLeft = 0.1 + 0.13 * listen + 0.05 * talk + 0.3 * react(t); shape.SmileRight = 0.08 + 0.12 * listen + 0.05 * talk + 0.27 * react(t);
    // Brows lift a little for a question and on the words he stresses
    const ask = mine.reduce((m, l) => l.text.endsWith('?') ? Math.max(m, smooth((t - l.start) / 0.5) * (1 - smooth((t - l.end) / 0.8))) : m, 0);
    shape.BrowInnerUp = 0.05 + 0.2 * ask + 0.14 * stress(t) + 0.22 * react(t);
    // A real smile reaches the cheeks, eyes and brows. It eases while he forms words.
    const g = glad(t) * (1 - 0.4 * talk), both = (n, v) => { for (const side of ['Left', 'Right']) shape[n + side] = (shape[n + side] ?? 0) + v * g; };
    if (g > 0) { both('Smile', 1.75); both('Dimple', 1); both('CheekSquint', 1); both('Squint', 0.8); both('BrowOuterUp', 0.45); shape.BrowInnerUp += 0.32 * g; shape.E = (shape.E ?? 0) + 0.12 * g; }
  }
  const stress = (t) => beats.reduce((m, b) => Math.max(m, Math.exp(-(((t - b) / 0.2) ** 2))), 0);
  return { VISEMES, update, /** A small dip of the head on stressed words. */ nod: (t) => 0.1 * glad(t) - 0.045 * beats.reduce((m, b) => m + Math.exp(-(((t - b - 0.05) / 0.2) ** 2)), 0) * during('person', t)
    - 0.075 * reacts.reduce((m, s) => m + Math.exp(-(((t - s - 0.18) / 0.17) ** 2)) + 0.5 * Math.exp(-(((t - s - 0.62) / 0.16) ** 2)), 0) };
}
