"""Fits the music to the film: python tools/fit-music.py full.mp3 events.json   -> sound/music.mp3
Repeats or drops whole bars where the notes match best, so the lift lands on the dive into the mirror and the ending on the goodbye."""
import json, subprocess, sys
import numpy as np
RATE = 44100; film = json.load(open(sys.argv[2])); dive, end = film['cues']['dive'], film['duration']
a = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', sys.argv[1], '-ac', '2', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float).reshape(-1, 2)
m = a.mean(1); H = 441; n = (len(m) - 4096) // H; w = np.hanning(4096)
spec = np.array([np.abs(np.fft.rfft(m[i * H:i * H + 4096] * w))[:400] for i in range(n)]); flux = np.r_[0, np.maximum(0, np.diff(np.log1p(20 * spec), axis=0)).sum(1)]
rms = np.convolve(np.sqrt((spec ** 2).sum(1)), np.ones(60) / 60, 'same')
quiet = 7000 + int(np.argmin(rms[7000:9500])); e = np.sqrt((spec ** 2).sum(1)); lift = quiet + int(np.flatnonzero(e[quiet:] > e[2000:7000].mean() * 1.05)[0]) + 3      # the short break, then the lift
close = int(np.flatnonzero(rms > rms[2000:13000].mean() * 0.45)[-1])                                      # the last chord begins to ring out
f = flux - flux.mean(); ac = [np.dot(f[:-l], f[l:]) for l in range(300, 360)]; bar = (300 + int(np.argmax(ac))) / 100
beat = np.array([np.dot(f[:-l], f[l:]) for l in range(1300, 1360)]); bar = (1300 + int(np.argmax(beat))) / 400
print(f'bar {bar:.3f} s, lift at {lift / 100:.2f}, rings out from {close / 100:.2f}')
log = np.log1p(20 * spec)
def best(lo, hi, jump):
    """Where leaving at c and carrying on at c + jump is least noticeable."""
    j = int(jump * 100); c = [(np.linalg.norm(log[i - 100:i + 200] - log[i + j - 100:i + j + 200]), i) for i in range(int(lo * 100), int(hi * 100), 4)]; s, i = min(c)
    print(f'  jump {jump:+.2f} s at {i / 100:.2f}, difference {s / np.median([x for x, _ in c]):.2f} of usual'); return i / 100
need = dive - lift / 100; more = int(np.ceil(need / bar)) if need > 0 else 0; start = more * bar - need
x = best(12 + more * bar, lift / 100 - 14, -more * bar) if more else None
drop = max(0, round((dive + (close - lift) / 100 - (end - 3.6)) / bar)); y = best(lift / 100 + 10, close / 100 - drop * bar - 10, drop * bar) if drop else None
pieces = [(start, x), (x - more * bar, y), (y + drop * bar, len(m) / RATE)]
fade = int(0.35 * RATE); out = np.zeros((0, 2))
for s, e in pieces:
    p = a[max(0, int(s * RATE) - (fade // 2 if len(out) else 0)):int(e * RATE) + fade // 2]
    if len(out): k = np.linspace(0, np.pi / 2, fade)[:, None]; out = np.concatenate([out[:-fade], out[-fade:] * np.cos(k) + p[:fade] * np.sin(k), p[fade:]])
    else: out = p
print(f'length {len(out) / RATE:.1f} s for a film of {end:.1f} s; starts {start:.2f} s in; rings out from {(y and dive + (close - lift) / 100 - drop * bar):.1f} s')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-', '-b:a', '192k', 'sound/music.mp3'], input=out.astype(np.float32).tobytes(), check=True)
