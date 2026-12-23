// When he looks at the mirror and when he goes back to what he was doing. Head and eyes both follow this.
import { smooth } from './util.js';

const TURN = 1.15;      // seconds a head turn takes
const SETTLE = 0.6;     // shortest time worth looking away for

export function createAttention(timeline) {
  const lines = timeline.scenes.flatMap((s) => s.lines), { sit, stand } = timeline.cues, holds = [];
  for (const l of lines) {
    // He turns before he speaks. When the mirror speaks he watches the start of the answer, then carries on working.
    const [from, to] = l.speaker === 'person' ? [l.start - 0.6, l.end + 0.3] : [l.start - 0.2, l.start + Math.min(0.9, (l.end - l.start) * 0.4)];
    const last = holds.at(-1);
    if (last && from - last[1] < TURN + SETTLE) last[1] = Math.max(last[1], to); else holds.push([from, to]);
  }
  const ease = (t, time, lead) => holds.reduce((k, [a, b]) => Math.max(k, smooth((t + lead - a) / time) * (1 - smooth((t + lead - b) / time))), 0);
  return {
    holds,
    head: (t) => ease(t, TURN, 0),
    eyes: (t) => ease(t, 0.26, -0.04),   // the eyes jump there first and the head catches up
    turns: holds.flat().filter((t) => Math.abs(t - sit) > 0.6 && Math.abs(t - stand) > 0.6),
  };
}
