// Recalculates the bounced light after the room changes: npm run bake [-- samples]
// Needs Playwright, and a Python with Blender's module: PYTHON=path/to/python (pip install bpy==5.1.2 numpy)
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');

await mkdir('out/bake', { recursive: true }); await mkdir('public/bake', { recursive: true });
const server = await createServer({ server: { port: 0, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
page.on('pageerror', (e) => console.error(e.message));
await page.goto(`http://localhost:${server.httpServer.address().port}/?capture`);
await page.waitForFunction(() => window.film?.ready, null, { timeout: 60000 });
const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => {
  const d = window.film.exportForBake();
  window.__info = { meshes: d.meshes, sun: d.sun };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([d.bin])); a.download = 'scene.bin'; a.click();
})]);
await download.saveAs('out/bake/scene.bin');
const info = await page.evaluate(() => window.__info);
await writeFile('out/bake/scene.json', JSON.stringify(info));
await browser.close(); await server.close();
const n = info.meshes.filter((m) => m.target).reduce((a, m) => a + m.verts, 0);
console.log(`${info.meshes.length} meshes, ${n} points to light`);
const run = spawnSync(process.env.PYTHON ?? 'python3', ['tools/bake.py', process.argv[2] ?? '256'], { stdio: 'inherit' });
process.exit(run.status ?? 1);
