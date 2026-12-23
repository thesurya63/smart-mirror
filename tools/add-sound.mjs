// Puts the voices, and a very soft room hum, under a silent film: node tools/add-sound.mjs silent.mp4 film.mp4
import { createServer } from 'vite';
import { spawnSync } from 'node:child_process';
const [picture, out] = process.argv.slice(2);
const server = await createServer({ server: { middlewareMode: true, hmr: false }, logLevel: 'error' });
const { buildTimeline } = await server.ssrLoadModule('/src/timeline.js');
const film = buildTimeline(), lines = film.scenes.flatMap((s) => s.lines); await server.close();
const delay = lines.map((l, i) => `[${i + 1}:a]adelay=${Math.round(l.start * 1000)}:all=1[a${i}]`).join(';');
const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', picture, ...lines.flatMap((l) => ['-i', `public/voice/${l.id}.mp3`]), '-filter_complex',
  `${delay};anoisesrc=color=brown:amplitude=0.012:seed=3:r=44100:d=${film.duration},lowpass=f=500,afade=t=in:d=1.5,afade=t=out:st=${film.duration - 2}:d=2[room];[room]${lines.map((_, i) => `[a${i}]`).join('')}amix=inputs=${lines.length + 1}:normalize=0:duration=first[out]`,
  '-map', '0:v', '-map', '[out]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ac', '2', '-movflags', '+faststart', out], { stdio: 'inherit' });
console.log(r.status === 0 ? `wrote ${out}` : 'ffmpeg failed'); process.exit(r.status);
