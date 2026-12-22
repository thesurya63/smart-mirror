"""Generates the floor tile and city facade textures. Needs numpy and Pillow.
python3 tools/make-textures.py"""
import numpy as np
from PIL import Image
rng = np.random.default_rng(15)
OUT = 'public/textures/'

def fractal(n, power, seed, stretch=(1, 1)):
    r = np.random.default_rng(seed)
    fy, fx = np.meshgrid(np.fft.fftfreq(n) * n * stretch[0], np.fft.fftfreq(n) * n * stretch[1], indexing='ij')
    f = np.hypot(fx, fy); f[0, 0] = 1
    a = np.fft.ifft2(np.fft.fft2(r.standard_normal((n, n))) / f ** power).real
    return (a - a.mean()) / a.std()

def save(a, name, q=92):
    Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8)).save(OUT + name, quality=q)

# ---- Polished porcelain, 4 x 4 tiles of 0.8 m, each cut from a different part of the stone
N, K = 2048, 4
T = N // K
base, warp, fine = fractal(N, 1.7, 1), fractal(N, 2.0, 2), fractal(N, 0.7, 3)
vein = np.exp(-np.abs(fractal(N, 1.75, 4, (1, 1.6)) + 0.25 * warp) * 16) * np.clip(0.55 + 0.6 * fractal(N, 2.2, 5), 0, 1)
hair = np.exp(-np.abs(fractal(N, 1.6, 6, (1.5, 1))) * 34) * np.clip(0.4 + 0.6 * fractal(N, 2.1, 7), 0, 1)
tone = 0.018 * base + 0.007 * fine - 0.13 * vein - 0.07 * hair
col = np.zeros((N, N, 3)); rough = np.zeros((N, N)); height = np.ones((N, N))
for i in range(K):
    for j in range(K):
        y, x = rng.integers(0, N, 2)
        t = np.roll(tone, (-y, -x), (0, 1))[:T, :T]
        r = np.roll(fine, (-y, -x), (0, 1))[:T, :T]
        if rng.random() < .5: t = t[::-1]
        if rng.random() < .5: t = t[:, ::-1]
        s = (slice(i * T, i * T + T), slice(j * T, j * T + T))
        c = np.array([0.80, 0.775, 0.735]) + rng.normal(0, 0.009)
        col[s] = c + t[..., None] * np.array([1.0, 1.04, 1.12])
        rough[s] = 0.17 + 0.012 * r + rng.normal(0, 0.006)
d = np.minimum(np.arange(N) % T, T - 1 - np.arange(N) % T)
edge = np.minimum.outer(d, d)
g = edge < 2
col[g] = np.array([0.56, 0.54, 0.51]); rough[g] = 0.8
height = np.clip((edge - 1) / 3, 0, 1)
gy, gx = np.gradient(height)
n = np.dstack([-gx * 1.2, gy * 1.2, np.ones_like(gx)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
save(col, 'tile_diff.jpg'); save(rough, 'tile_rough.jpg'); save(n * .5 + .5, 'tile_nor_gl.jpg')

# ---- City facades. Each image covers 32 m x 32 m, ten storeys.
def facade(name, wall, bays, win_w, win_h, glass, seed, vary):
    r = np.random.default_rng(seed); M = 1024; F = 10
    img = np.ones((M, M, 3)) * wall + 0.02 * fractal(M, 1.2, seed)[..., None]
    for f in range(F):
        for b in range(bays):
            y0, x0 = f * M / F, b * M / bays
            a, bb = int(y0 + (1 - win_h) * .5 * M / F), int(y0 + (1 + win_h) * .5 * M / F)
            c, dd = int(x0 + (1 - win_w) * .5 * M / bays), int(x0 + (1 + win_w) * .5 * M / bays)
            g = np.array(glass) * (1 + r.normal(0, vary))
            if r.random() < .16: g = np.array([.72, .69, .63]) * r.uniform(.6, 1)     # blind down
            elif r.random() < .05: g = np.array([.95, .78, .5])                        # light on
            ramp = np.linspace(1.15, .8, bb - a)[:, None, None]
            img[a:bb, c:dd] = g * ramp
            img[a:a + 2, c:dd] *= .55; img[a:bb, c:c + 1] *= .7
    save(img, name, 88)
facade('facade_glass.jpg', (.34, .38, .42), 16, .93, .86, (.36, .41, .46), 1, .07)
facade('facade_stone.jpg', (.70, .65, .58), 10, .50, .58, (.20, .25, .30), 2, .2)
facade('facade_white.jpg', (.80, .79, .77), 8, .74, .50, (.24, .30, .36), 3, .2)
print('ok')
