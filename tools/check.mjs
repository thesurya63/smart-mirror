// Opens the film, saves stills, and fails on console errors or if the same time gives a different picture.
// node tools/check.mjs [seconds,seconds,...] [width]
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
const { chromium } = createRequire(import.meta.url)('playwright');

const times = (process.argv[2] ?? '0,2.7,4,5.3,8').split(',').map(Number);
const width = +(process.argv[3] ?? 1280);
const height = Math.round((width * 9) / 16);
await mkdir('out', { recursive: true });
const server = await createServer({ server: { port: 0, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const errors = [];
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !m.text().includes('GPU stall')) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => errors.push(`failed: ${r.url()}`));
  await page.goto(`http://localhost:${server.httpServer.address().port}/?capture`);
  for (let i = 0; i < 240 && !errors.length; i++) { // stop at once if loading breaks
    if (await page.evaluate(() => !!window.film?.ready)) break;
    await page.waitForTimeout(250);
  }
  if (!(await page.evaluate(() => !!window.film?.ready))) errors.push('the film did not load');
  else {
    const shot = async (t, path) => {
      const a = Date.now();
      await page.evaluate((x) => window.film.seek(x), t);
      const png = await page.screenshot({ path });
      return { ms: Date.now() - a, hash: createHash('sha256').update(png).digest('hex') };
    };
    const first = {};
    for (const t of times) { const s = await shot(t, `out/still-${t}.png`); first[t] = s.hash; console.log(`t=${t}s  ${s.ms} ms`); }
    // The half of the room that the mirror reflects
    await page.evaluate(() => window.film.view([0.95, 1.6, -2.9], [-0.6, 1.0, 2.5], 75));
    await page.screenshot({ path: 'out/still-reverse.png' });
    const again = await shot(times[0]);
    const same = again.hash === first[times[0]];
    console.log(`same time, same picture: ${same ? 'yes' : 'NO'}`);
    console.log(`film length: ${(await page.evaluate(() => window.film.duration)).toFixed(1)} s`);
    failed ||= !same;
  }
} finally { await browser.close(); await server.close(); }
console.log(errors.length ? `console problems:\n${[...new Set(errors)].join('\n')}` : 'console: clean');
process.exit(failed || errors.length ? 1 : 0);
