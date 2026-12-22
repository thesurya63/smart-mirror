// Renders part of the film to a silent MP4: node tools/export.mjs [from] [to] [width] [file]
// Sound and the full 1080p export are added in steps 5 and 6.
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
const { chromium } = createRequire(import.meta.url)('playwright');

const FPS = 24;
const [from, to, width] = [process.argv[2] ?? 0, process.argv[3] ?? 8, process.argv[4] ?? 960].map(Number);
const file = process.argv[5] ?? 'out/preview.mp4';
await mkdir('out', { recursive: true });
const server = await createServer({ server: { port: 0, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width, height: Math.round((width * 9) / 16) } });
await page.goto(`http://localhost:${server.httpServer.address().port}/?capture`);
await page.waitForFunction(() => window.film?.ready, null, { timeout: 60000 });
const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
  '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] });
const total = Math.round((to - from) * FPS);
for (let i = 0; i < total; i++) {
  await page.evaluate((t) => window.film.seek(t), from + i / FPS);
  if (!ff.stdin.write(await page.screenshot({ type: 'jpeg', quality: 97 }))) await once(ff.stdin, 'drain');
  if (i % 48 === 0) console.log(`${i}/${total}`);
}
ff.stdin.end();
const [code] = await once(ff, 'close');
await browser.close(); await server.close();
console.log(code === 0 ? `wrote ${file}` : 'ffmpeg failed');
process.exit(code);
