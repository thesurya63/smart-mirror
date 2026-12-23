// Renders part of the film to an MP4 with its sound: node tools/export.mjs [from] [to] [width] [file]
// Add "silent" at the end for picture only.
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
const lines = process.argv[6] === 'silent' ? [] : (await page.evaluate(() => [...window.film.scenes.flatMap((s) => s.lines), { id: 'bed', start: 0, end: window.film.duration, file: 'public/sound/bed.mp3' }])).filter((l) => l.end + 0.3 > from && l.start < to);
const sound = lines.length ? [...lines.flatMap((l) => ['-ss', String(Math.max(0, from - l.start)), '-i', l.file ?? `public/voice/${l.id}.mp3`]), '-filter_complex',
  lines.map((l, i) => `[${i + 1}:a]adelay=${Math.round(Math.max(0, l.start - from) * 1000)}:all=1[a${i}]`).join(';') + `;${lines.map((_, i) => `[a${i}]`).join('')}amix=inputs=${lines.length}:normalize=0,apad[out]`,
  '-map', '0:v', '-map', '[out]', '-t', String(to - from), '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-ac', '2'] : [];
const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', ...sound,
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
