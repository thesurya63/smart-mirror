"""Cuts one long recording into lines at its pauses: python tools/cut-take.py take.mp3 <folder> wake-0 briefing-0 ...
The takes were made with ElevenLabs (multilingual v2; Will for him, Sarah for the mirror), with a 1.2 second break between lines."""
import subprocess, sys
import numpy as np
tempo = float(sys.argv.pop(1)[8:]) if sys.argv[1].startswith('--tempo=') else 1   # --tempo=0.92 speaks a little slower
at = [float(x) for x in sys.argv.pop(1)[7:].split(',')] if sys.argv[1].startswith('--cuts=') else None   # --cuts=1.5,5.4: about where each line ends, for uneven pauses
take, folder, names, RATE = sys.argv[1], sys.argv[2], sys.argv[3:], 16000
a = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', take, '-ac', '1', '-ar', str(RATE), '-f', 's16le', '-'], capture_output=True, check=True).stdout, np.int16).astype(float)
level = np.sqrt(np.mean(a[:len(a) // 160 * 160].reshape(-1, 160) ** 2, axis=1)); loud = np.flatnonzero(level > level.max() * 0.02)
if at:
    near = lambda c: max((i for i in range(len(loud) - 1) if loud[i] < (c + 0.6) * 100 and loud[i + 1] > (c - 0.6) * 100), key=lambda i: loud[i + 1] - loud[i])
    gaps = [near(c) for c in at]; assert len(set(gaps)) == len(names) - 1; print('pauses:', [round(float(loud[i + 1] - loud[i]) / 100, 2) for i in gaps])
else:
    gaps = sorted(sorted(range(len(loud) - 1), key=lambda i: loud[i] - loud[i + 1])[:len(names) - 1])
    sizes = sorted((np.diff(loud) / 100), reverse=True); print('pauses between lines:', [round(float(x), 2) for x in sizes[:len(names) - 1]], 'next longest:', round(float(sizes[len(names) - 1]), 2))
    assert sizes[len(names) - 2] > sizes[len(names) - 1] + 0.15, 'the pauses do not clearly separate the lines'
starts = [loud[0], *(loud[i + 1] for i in gaps)]; ends = [*(loud[i] for i in gaps), loud[-1]]
for n, s, e in zip(names, starts, ends):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(max(0, s / 100 - 0.12)), '-to', str(e / 100 + 0.2), '-i', take, '-af', f'atempo={tempo}', f'{folder}/{n}.wav'], check=True); print(n, round((e - s) / 100, 2))
