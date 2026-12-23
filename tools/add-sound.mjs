// Puts the voices and public/sound/bed.mp3 (music, steps, keys, touch) under a silent film: node tools/add-sound.mjs silent.mp4 film.mp4
import { createServer } from 'vite';
import { spawnSync } from 'node:child_process';
const [picture, out] = process.argv.slice(2);
const server = await createServer({ server: { middlewareMode: true, hmr: false }, logLevel: 'error' });
const { buildTimeline } = await server.ssrLoadModule('/src/timeline.js');
const lines = buildTimeline().scenes.flatMap((s) => s.lines); await server.close();
const delay = lines.map((l, i) => `[${i + 2}:a]adelay=${Math.round(l.start * 1000)}:all=1,aformat=channel_layouts=stereo[a${i}]`).join(';');
const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', picture, '-i', 'public/sound/bed.mp3', ...lines.flatMap((l) => ['-i', `public/voice/${l.id}.mp3`]), '-filter_complex',
  `${delay};[1:a]${lines.map((_, i) => `[a${i}]`).join('')}amix=inputs=${lines.length + 1}:normalize=0:duration=first,alimiter=limit=0.89:level=0[out]`,
  '-map', '0:v', '-map', '[out]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', '-ac', '2', '-movflags', '+faststart', out], { stdio: 'inherit' });
console.log(r.status === 0 ? `wrote ${out}` : 'ffmpeg failed'); process.exit(r.status);
