// The only clock. Turns the script and the real length of each voice clip into scene and line times.
import script from './script.json';
import voice from './voice.json';

const GAP = 0.5, REPLY = 0.32; // pause after each line, and before he reacts to an answer, seconds

export function buildTimeline() {
  const scenes = [];
  let t = 0;
  for (const s of script.scenes) {
    const start = t;
    t += s.lead;
    let n = 0;
    const lines = s.lines.map(([speaker, text, name], i) => {   // a line with its own name does not take a number
      const id = name ?? `${s.id}-${n++}`;
      const line = { id, speaker, text, start: t, end: t + voice[id].length };
      t = line.end + (speaker === 'mirror' && s.lines[i + 1]?.[0] === 'person' ? REPLY : GAP);
      return line;
    });
    t += s.tail;
    scenes.push({ id: s.id, start, end: t, lines });
  }
  const duration = t;
  const scene = (id) => scenes.find((s) => s.id === id);
  // Moments that are not lines: the finger lands, the film dives into the screen, and comes back out
  const touch = scene('how').lines.at(-1).end + 1.1;
  // He sits down and stands up while the camera is elsewhere
  const line = (id) => scenes.flatMap((s) => s.lines).find((l) => l.id === id);
  const cues = { sit: line('briefing-6').start - 0.3, stand: line('how-0').start - 0.5, touch, dive: touch + 1.5, surface: scene('inside').end + 0.3 };
  return {
    scenes,
    duration, cues, scene,
    /** Where the film is at time t. Pure: same t, same answer. */
    at(time) {
      const c = Math.min(Math.max(time, 0), duration);
      const scene = scenes.find((s) => c < s.end) ?? scenes.at(-1);
      const line = scene.lines.find((l) => c >= l.start && c < l.end) ?? null;
      return { t: c, scene, line, progress: (c - scene.start) / (scene.end - scene.start) };
    },
  };
}
