// Downloads a CC0 model from Poly Haven: node tools/fetch-model.mjs <outDir> <name...>
import { mkdir, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
const run = promisify(execFile);
const BASE = 'https://dl.polyhaven.org/file/ph-assets/Models';
const [out, ...names] = process.argv.slice(2);

async function get(url) {
  const { stdout } = await run('curl', ['-sSfL', '-m', '60', '--retry', '2', url], { encoding: 'buffer', maxBuffer: 1 << 28 });
  return stdout;
}
await Promise.all(names.map(async (n) => {
  try {
    const dir = path.join(out, n);
    await mkdir(path.join(dir, 'textures'), { recursive: true });
    const raw = await get(`${BASE}/gltf/1k/${n}/${n}_1k.gltf`);
    const g = JSON.parse(raw);
    await writeFile(path.join(dir, `${n}.gltf`), raw);
    const uris = [...(g.buffers ?? []), ...(g.images ?? [])].map((x) => x.uri).filter(Boolean);
    for (const u of uris) {
      if (u.includes('..') || path.isAbsolute(u)) throw new Error(`unsafe path ${u}`);
      const file = path.basename(u);
      const ext = path.extname(file).slice(1);
      const tries = u.endsWith('.bin')
        ? [`${BASE}/gltf/1k/${n}/${file}`, `${BASE}/gltf/4k/${n}/${file}`, `${BASE}/gltf/8k/${n}/${file}`]
        : [`${BASE}/${ext}/1k/${n}/${file}`];
      let data;
      for (const t of tries) { try { data = await get(t); break; } catch {} }
      if (!data) throw new Error(`missing ${u}`);
      await writeFile(path.join(dir, u), data);
    }
    console.log('ok', n);
  } catch (e) { console.log('FAIL', n, e.message.slice(0, 200)); }
}));
