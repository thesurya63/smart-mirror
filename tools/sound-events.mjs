// Finds when things in the picture make a sound: node tools/sound-events.mjs events.json
// Each foot landing, key press and the touch, with how far it is from the camera and how far left or right.
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
const { chromium } = createRequire(import.meta.url)('playwright');
const server = await createServer({ server: { port: 0, hmr: false }, logLevel: 'error' }); await server.listen();
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }), page = await browser.newPage({ viewport: { width: 160, height: 90 } });
await page.goto(`http://localhost:${server.httpServer.address().port}/?capture`);
await page.waitForFunction(() => window.film?.ready, null, { timeout: 60000 });
const events = await page.evaluate(() => {
  const { sit, stand, touch, dive, surface } = film.cues, out = { duration: film.duration, cues: film.cues, lines: film.scenes.flatMap((s) => s.lines).map(({ id, start, end }) => ({ id, start, end })), events: [] }, D = 1 / 60;
  const views = new Map(), heard = (t, at) => { // the camera barely moves within half a second, unless the shot changes
    const k = Math.floor(t * 2); if (!views.has(k)) { film.seek(t); views.set(k, film.camera.matrixWorldInverse.clone()); }
    const p = film.camera.position.clone().set(...at).applyMatrix4(views.get(k)); return { far: +p.length().toFixed(2), pan: +(p.x / p.length()).toFixed(2), seen: p.z < 0 && Math.abs(p.x / p.z) < 0.75 };
  };
  for (const [from, to] of [[0, sit - 0.15], [stand, dive]]) for (const foot of ['L_Foot', 'R_Foot']) {
    let before = null, swinging = false, last = -1;
    const toe = foot.replace('Foot', 'Toe0');
    for (let t = from; t < to; t += D) {
      film.pose(t); const p = film.joint(foot), q = film.joint(toe), speed = before ? Math.hypot(p[0] - before[0], p[2] - before[2]) / D : 0; before = p;
      // Height of the heel and the toe over the floor: standing flat, the ankle is at 0.106 and the toe joint at 0.006
      const tilt = Math.asin(Math.max(-1, Math.min(1, (q[1] - p[1] + 0.1) / 0.15))), sole = Math.min(p[1] - 0.106 * Math.cos(tilt) - 0.06 * Math.sin(tilt), q[1] - 0.006);
      if (speed > 0.8 && sole > 0.02) swinging = true;
      if (swinging && sole < 0.013 && speed < 1.2) { swinging = false; if (t - last > 0.3) { last = t; out.events.push({ kind: 'step', t, at: p }); } }
    }
  }
  const n = film.strokes.map((s) => ({ kind: s.key === ' ' ? 'space' : 'key', t: s.t, at: [2.0, 0.79, -2.5] }));
  out.events.push(...n, { kind: 'touch', t: touch, at: [1.0, 1.4, -2.2] });
  out.events = out.events.sort((a, b) => a.t - b.t).map(({ at, ...e }) => ({ ...e, t: +e.t.toFixed(3), ...heard(e.t, at) }));
  return out;
});
await writeFile(process.argv[2], JSON.stringify(events)); await browser.close(); await server.close();
console.log(events.events.filter((e) => e.kind === 'step').length, 'steps,', events.events.filter((e) => e.kind !== 'step').length - 1, 'keys'); process.exit(0);
