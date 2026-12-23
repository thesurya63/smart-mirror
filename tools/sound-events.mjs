// Finds when things in the picture make a sound: node tools/sound-events.mjs events.json
// Each foot landing, key press and the touch, with how far it is from the camera and how far left or right.
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
const { chromium } = createRequire(import.meta.url)('playwright');
const server = await createServer({ server: { port: 0, hmr: false }, logLevel: 'error' }); await server.listen();
// He walks in three stretches of the film: each is searched in a browser of its own, side by side
const parts = await Promise.all([0, 1, 2].map(async (part) => {
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }), page = await browser.newPage({ viewport: { width: 160, height: 90 } });
await page.goto(`http://localhost:${server.httpServer.address().port}/?capture`);
await page.waitForFunction(() => window.film?.ready, null, { timeout: 60000 });
const found = await page.evaluate((part) => {
  const { sit, stand, touch, dive, surface } = film.cues, out = { duration: film.duration, cues: film.cues, lines: film.scenes.flatMap((s) => s.lines).map(({ id, start, end }) => ({ id, start, end })), events: [] }, D = 1 / 60;
  const views = new Map(), heard = (t, at) => { // the camera barely moves within half a second, unless the shot changes
    const k = Math.floor(t * 2); if (!views.has(k)) { film.seek(t); views.set(k, film.camera.matrixWorldInverse.clone()); }
    const p = film.camera.position.clone().set(...at).applyMatrix4(views.get(k)); return { far: +p.length().toFixed(2), pan: +(p.x / p.length()).toFixed(2), seen: p.z < 0 && Math.abs(p.x / p.z) < 0.75 };
  };
  for (const [from, to] of [[0, sit - 0.15], [stand, dive], [out.lines.at(-1).end, film.duration]].slice(part, part + 1)) {
    const feet = ['L', 'R'].map((side) => ({ foot: side + '_Foot', toe: side + '_Toe0', before: null, swinging: false, last: -1 }));
    for (let t = from; t < to; t += D) {
      film.pose(t);
      for (const f of feet) {
        const p = film.joint(f.foot), q = film.joint(f.toe), speed = f.before ? Math.hypot(p[0] - f.before[0], p[2] - f.before[2]) / D : 0; f.before = p;
        // Height of the heel and the toe over the floor: standing flat, the ankle is at 0.106 and the toe joint at 0.006
        const tilt = Math.asin(Math.max(-1, Math.min(1, (q[1] - p[1] + 0.1) / 0.15))), sole = Math.min(p[1] - 0.106 * Math.cos(tilt) - 0.06 * Math.sin(tilt), q[1] - 0.006);
        if (speed > 0.8 && sole > 0.02) f.swinging = true;
        if (f.swinging && sole < 0.013 && speed < 1.2) { f.swinging = false; if (t - f.last > 0.3) { f.last = t; out.events.push({ kind: 'step', t, at: p }); } }
      }
    }
  }
  const n = part ? [] : film.strokes.map((s) => ({ kind: s.key === ' ' ? 'space' : 'key', t: s.t, at: [2.0, 0.79, -2.5] }));
  out.events.push(...n, ...(part ? [] : [{ kind: 'touch', t: touch, at: [1.0, 1.4, -2.2] }]));
  out.events = out.events.sort((a, b) => a.t - b.t).map(({ at, ...e }) => ({ ...e, t: +e.t.toFixed(3), ...heard(e.t, at) }));
  return out;
}, part);
await browser.close(); return found;
}));
const events = { ...parts[0], events: parts.flatMap((p) => p.events).sort((a, b) => a.t - b.t) };
await writeFile(process.argv[2], JSON.stringify(events)); await server.close();
console.log(events.events.filter((e) => e.kind === 'step').length, 'steps,', events.events.filter((e) => e.kind !== 'step').length - 1, 'keys'); process.exit(0);
