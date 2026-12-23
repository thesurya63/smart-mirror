"""Turns the renders of parts-picture.mjs into small see-through pictures: python tools/parts-layers.py <renders> <out> [width]"""
import json, sys, os
import numpy as np
from PIL import Image
src, out = sys.argv[1:3]; W = int(sys.argv[3]) if len(sys.argv) > 3 else 1600; os.makedirs(out, exist_ok=True)
meta = json.load(open(f'{src}/spots.json')); boxes = {}
def cut(name, width, crop=True, q=86):
    a = np.asarray(Image.open(f'{src}/{name}.png').convert('RGB'), np.float32) / 255; m = np.asarray(Image.open(f'{src}/{name}-mask.png').convert('L'), np.float32) / 255
    h = round(width * a.shape[0] / a.shape[1]); size = lambda x: np.asarray(Image.fromarray(x).resize((width, h), Image.BOX if x.shape[1] % width == 0 else Image.LANCZOS))
    rgb = np.stack([size(a[..., i]) for i in range(3)], -1); al = np.clip(size(m), 0, 1)
    rgb = np.clip(rgb / np.maximum(al, 1e-3)[..., None], 0, 1)     # drawn on black: take the black back out of soft edges
    ys, xs = np.where(al > 0.02); x0, x1, y0, y1 = (max(xs.min() - 2, 0), min(xs.max() + 3, width), max(ys.min() - 2, 0), min(ys.max() + 3, h)) if crop else (0, width, 0, h)
    Image.fromarray((np.dstack([rgb, al])[y0:y1, x0:x1] * 255).round().astype(np.uint8), 'RGBA').save(f'{out}/{name}.webp', quality=q, method=6)
    return [round(100 * v, 2) for v in (x0 / width, y0 / h, (x1 - x0) / width, (y1 - y0) / h)]
for n in [*meta['layers'], 'whole']: boxes[n] = cut(n, W)
for n in meta['spots']:
    b = cut(f'close-{n}', 960); meta['spots'][n] = {'size': b, 'at': [[t, round((x - b[0]) / b[2] * 100, 1), round((y - b[1]) / b[3] * 100, 1)] for t, x, y in meta['spots'][n]]}
ids = np.asarray(Image.open(f'{src}/ids.png').convert('L').resize((1, 1))) if False else np.asarray(Image.open(f'{src}/ids.png').convert('RGB'))[..., 0]
ids = np.round(ids / 20).astype(int); gw, gh = 110, 90; ky, kx = ids.shape[0] // gh, ids.shape[1] // gw; grid = ''
for j in range(gh):
    for i in range(gw):
        c = np.bincount(ids[j * ky:(j + 1) * ky, i * kx:(i + 1) * kx].ravel(), minlength=10)[:10]; c[0] = 0; grid += str(c.argmax()) if c.max() > 0.08 * kx * ky else '0'
json.dump({'boxes': boxes, 'home': meta['home'], 'apart': meta['apart'], 'layers': meta['layers'], 'spots': meta['spots'], 'grid': grid}, open(f'{src}/page.json', 'w'))
print({f: os.path.getsize(f'{out}/{f}') // 1024 for f in sorted(os.listdir(out))}, meta['home'], meta['apart'])
