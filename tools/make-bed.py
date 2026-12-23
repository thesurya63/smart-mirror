"""Mixes everything except the voices into one track: python tools/make-bed.py events.json   (events from tools/sound-events.mjs)
Reads sound/music.mp3 (made with ElevenLabs, fitted by tools/fit-music.py), builds the steps, keys and touch sound itself, and writes public/sound/bed.mp3.
Each step and key press sits on its exact moment, louder when close to the camera, and the music drops under the voices."""
import json, subprocess, sys
from pathlib import Path
import numpy as np

RATE, rng = 44100, np.random.default_rng(5)
film = json.load(open(sys.argv[1])); total = int(film['duration'] * RATE); out = np.zeros((total, 2)); parts = {}
db = lambda d: 10 ** (d / 20)

def load(path, channels=1, extra='anull'):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-af', extra, '-ac', str(channels), '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.float32).astype(float); return a.reshape(-1, channels) if channels > 1 else a

def noise(n, low, high):
    """Noise between two pitches, with soft edges."""
    f = np.fft.rfftfreq(n, 1 / RATE); y = np.fft.irfft(np.fft.rfft(rng.normal(size=n)) / (1 + (low / np.maximum(f, 1)) ** 4) ** 0.5 / (1 + (f / high) ** 4) ** 0.5, n); return y / np.abs(y).max()
def ring(n, pitch, fade):
    t = np.arange(n) / RATE; return np.sin(2 * np.pi * pitch * t + rng.uniform(0, 0.6)) * np.exp(-t / fade)
def shape(n, start, rise, fade):
    t = np.arange(n) / RATE - start; return np.where(t < 0, 0, np.minimum(1, np.maximum(t, 0) / rise) * np.exp(-np.maximum(t, 0) / fade))
def finish(y): y = y - y.mean(); k = 400; y[-k:] *= np.linspace(1, 0, k); return y / np.abs(y).max()

def make_step():
    """A soft sneaker on tile: the heel's dull thud, the sole rolling down, and a faint scuff as the toe settles."""
    n = int(0.36 * RATE); roll = rng.uniform(0.075, 0.11); u = rng.uniform
    heel = (ring(n, u(82, 104), 0.028) * 0.9 + ring(n, u(165, 210), 0.016) * 0.45 + ring(n, u(340, 430), 0.008) * 0.2) * shape(n, 0, 0.003, 0.05)
    tap = noise(n, 500, 2300) * shape(n, 0.001, 0.0015, u(0.007, 0.011)) * 0.42
    sole = noise(n, 180, 1100) * shape(n, roll, 0.012, u(0.02, 0.03)) * u(0.26, 0.38) + noise(n, 900, 3200) * shape(n, roll + 0.004, 0.006, 0.014) * u(0.1, 0.16)
    scuff = noise(n, 1500, 5200) * shape(n, 0.02, 0.04, u(0.04, 0.06)) * u(0.02, 0.05)
    return finish(heel + tap + sole + scuff)
def make_key():
    """A flat keyboard: the cap meets the base with a short click and a small thock, then springs back more quietly."""
    n = int(0.15 * RATE); up = rng.uniform(0.062, 0.088); u = rng.uniform
    down = noise(n, 1500, 5200) * shape(n, 0, 0.0006, u(0.0025, 0.004)) * 0.7 + (ring(n, u(230, 320), 0.011) * 0.55 + ring(n, u(620, 860), 0.006) * 0.35 + ring(n, u(1700, 2300), 0.003) * 0.3) * shape(n, 0, 0.0008, 0.02)
    back = noise(n, 2200, 6500) * shape(n, up, 0.0008, u(0.002, 0.0035)) * u(0.14, 0.26) + np.roll(ring(n, u(900, 1300), 0.004), int(up * RATE)) * shape(n, up, 0.0008, 0.01) * 0.1
    return finish(down + back)

def put(kind, t, clip, gain, pan):
    """Adds a mono clip at time t. pan is -1 (left) to 1 (right)."""
    i = int(t * RATE); track = parts.setdefault(kind, np.zeros((total, 2))); n = min(len(clip), total - i); a = (np.clip(pan, -1, 1) * 0.7 + 1) * np.pi / 4
    track[i:i + n, 0] += clip[:n] * gain * np.cos(a) * 1.414; track[i:i + n, 1] += clip[:n] * gain * np.sin(a) * 1.414

def speed(clip, k): return np.interp(np.arange(0, len(clip) - 1, k), np.arange(len(clip)), clip)
def room(clip, amount):  # a few soft reflections from the walls
    y = np.concatenate([clip, np.zeros(int(0.16 * RATE))])
    for d, g in [(0.019, 0.5), (0.031, 0.38), (0.047, 0.27), (0.071, 0.17), (0.103, 0.1)]: n = int(d * RATE); y[n:n + len(clip)] += clip * g * amount
    return y

steps, keys = [make_step() for _ in range(10)], [make_key() for _ in range(18)]
last = {}
for e in film['events']:
    kind = e['kind']; far = max(0.35, e['far'])
    if kind == 'touch':
        # Two soft glass notes, then air that rises as the film moves into the screen
        t = np.arange(int(2.6 * RATE)) / RATE; note = lambda f, at: (t > at) * np.sin(2 * np.pi * f * (t - at)) * np.exp(-np.maximum(0, t - at) * 3.2) * np.minimum(1, np.maximum(0, t - at) / 0.006)
        bell = sum(note(f * m, at) * g for f, at, k in [(783.99, 0, 1), (1174.66, 0.09, 0.8)] for m, g in [(1, 0.6 * k), (2.0, 0.16 * k), (3.01, 0.06 * k)])
        put('touch', e['t'], room(bell, 0.6), 0.16, e['pan'])
        span = film['cues']['dive'] - e['t'] + 0.7; n = int(span * RATE); u = np.arange(n) / n; f = np.fft.rfftfreq(n, 1 / RATE); air = np.fft.irfft(np.fft.rfft(rng.normal(size=n)) * np.exp(-((np.log2(np.maximum(f, 1) / 700)) / 1.1) ** 2), n)
        peak = (film['cues']['dive'] - e['t']) / span; put('touch', e['t'], air / np.abs(air).max() * np.where(u < peak, (u / peak) ** 2.4, ((1 - u) / (1 - peak)) ** 1.5), 0.11, 0)
        continue
    pool = steps if kind == 'step' else keys; options = [i for i in range(len(pool)) if i != last.get(kind)]; pick = options[rng.integers(len(options))]; last[kind] = pick
    clip = speed(pool[pick], rng.uniform(0.95, 1.05) * (0.8 if kind == 'space' else 1))
    if kind == 'step': put('steps', e['t'], room(clip, 0.8), 0.17 * (2.2 / max(1.4, far)) * rng.uniform(0.85, 1.1), e['pan'])
    else: put('keys', e['t'], room(clip, 0.35), 0.075 * (1.0 / far) ** 0.75 * rng.uniform(0.7, 1.05), e['pan'])

# Music: even level, down under speech, up a little when nobody talks
music = load('sound/music.mp3', 2, 'loudnorm=I=-20:TP=-3:LRA=6'); print('music', round(len(music) / RATE, 1), 's')
if len(music) < total:  # carry on from the start with a long cross-fade
    x = 6 * RATE; body = music[:len(music) - 2 * RATE]
    while len(body) < total + x: k = np.linspace(0, np.pi / 2, x)[:, None]; body = np.concatenate([body[:-x], body[-x:] * np.cos(k) + music[:x] * np.sin(k), music[x:len(music) - 2 * RATE]])
    music = body
grid = np.arange(0, film['duration'], 0.05); talk = np.zeros(len(grid))
for l in film['lines']: talk[(grid > l['start'] - 0.35) & (grid < l['end'] + 0.45)] = 1
win = np.hanning(17); talk = np.convolve(np.pad(talk, 8, 'edge'), win / win.sum(), 'valid'); level = db(-7 - 7 * talk)
g = np.interp(np.arange(total) / RATE, grid, level); g[:3 * RATE] *= np.linspace(0, 1, 3 * RATE); g[-int(1.8 * RATE):] *= np.linspace(1, 0, int(1.8 * RATE))
parts['music'] = music[:total] * g[:, None]
q = np.fft.rfftfreq(total, 1 / RATE); hum = np.fft.irfft(np.fft.rfft(rng.normal(size=total)) * (q > 50) / np.maximum(q, 50) / (1 + (q / 350) ** 4), total); parts['room'] = np.repeat((hum / np.sqrt(np.mean(hum ** 2)) * 0.0016)[:, None], 2, 1)
for k, p in parts.items(): out += p; print(f'{k:6} loudest {20 * np.log10(np.abs(p).max()):.1f} dB')
fade = int(1.2 * RATE); out[-fade:] *= np.linspace(1, 0, fade)[:, None]
assert np.abs(out).max() < 0.8
Path('public/sound').mkdir(parents=True, exist_ok=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-', '-b:a', '192k', 'public/sound/bed.mp3'], input=out.astype(np.float32).tobytes(), check=True)
np.savez_compressed('out/bed-parts.npz', **{k: p[::20].astype(np.float32) for k, p in parts.items()})
