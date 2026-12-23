"""Prepares the recorded voices: python tools/voices.py <folder with wake-0.mp3, wake-1.mp3, ...>
Trims and levels each clip, writes public/voice/<id>.mp3, and measures where every sound falls (src/voice.json),
which sets the timing of the film and moves his mouth. Needs ffmpeg and: pip install pocketsphinx numpy"""
import json, re, subprocess, sys
from pathlib import Path
import numpy as np
from pocketsphinx import Decoder, get_model_path

SRC, OUT, RATE = Path(sys.argv[1]), Path('public/voice'), 16000
SPOKEN = {'10': 'ten', '3': 'three', '6': 'six', '8': 'eight', '4': 'four', '29': 'twenty nine', '6,200': 'six thousand two hundred', 'pm': 'p m'}
EXTRA = {'chiku': 'CH IY K UW', 'anil': 'AH N IY L'}
SOUND = {  # his voice is in the room; hers comes out of a small speaker in the wooden frame
    'person': 'highpass=f=70,aecho=0.9:0.5:23|41:0.07|0.045,loudnorm=I=-18:TP=-2:LRA=7',
    'mirror': 'highpass=f=150,lowpass=f=9500,equalizer=f=2600:t=q:w=1:g=1.5,aecho=0.9:0.5:19|37:0.05|0.03,loudnorm=I=-18:TP=-2:LRA=7'}

def pcm(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(RATE), '-f', 's16le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16)

def words(text):
    out = []
    for w in text.lower().split():
        w = w.strip('.,?:!'); out += SPOKEN.get(w, w).split()
    return out

def align(audio, text):
    """Where every word and sound falls, in seconds: [(word, [(sound, start, end), ...]), ...]. Tries a few times: the matcher can lose the end of a line."""
    clean = lambda w: re.sub(r'\(\d+\)', '', w); best = None
    for seed in range(8):
        got = [(clean(w), ps) for w, ps in align_once(audio, text, seed) if w[0] not in '<[+' and w != '(NULL)']
        if [w for w, _ in got] == words(text): return got
        if best is None or len(got) > len(best): best = got
    raise SystemExit(f'could not place every word of: {text}\n  found only {[w for w, _ in best]}')

def align_once(audio, text, seed):
    pad = 0.3 + 0.007 * seed; rng = np.random.default_rng(seed); quiet = lambda n: rng.integers(-3, 4, n).astype(np.int16)
    audio = (audio * (0.9 - 0.08 * seed)).astype(np.int16) + quiet(len(audio)) * (seed + 1); audio = np.concatenate([quiet(int(pad * RATE)), audio, quiet(int(pad * RATE))])
    d = Decoder(hmm=get_model_path('en-us/en-us'), dict=get_model_path('en-us/cmudict-en-us.dict'), lm=None, samprate=RATE, loglevel='FATAL', beam=1e-80, wbeam=1e-60, pbeam=1e-80)
    for w, p in EXTRA.items(): d.add_word(w, p, True)
    d.set_align_text(' '.join(words(text)))
    def run(): d.start_utt(); d.process_raw(audio.tobytes(), full_utt=True); d.end_utt()
    run(); assert d.hyp(), f'could not match the words: {text}'
    spans = [(w.word, w.start_frame, w.end_frame + 1) for w in d.seg()]
    try:
        d.set_alignment(); run()
        return [(w.name, [(p.name, p.start / 100 - pad, (p.start + p.duration) / 100 - pad) for p in w]) for w in d.get_alignment()]
    except RuntimeError:  # the words are placed but the sounds are not: share each word out, vowels getting twice the time
        out = []
        for w, a, b in spans:
            ps = (d.lookup_word(re.sub(r'\(\d+\)', '', w)) or 'SIL').split(); size = [2 if p[0] in 'AEIOU' else 1 for p in ps]; edge = np.cumsum([0, *size]) / sum(size) * (b - a) + a
            out.append((w, [(p, x / 100 - pad, y / 100 - pad) for p, x, y in zip(ps, edge, edge[1:])]))
        print('  (sounds estimated inside each word)'); return out

def main():
    OUT.mkdir(parents=True, exist_ok=True); result = {}
    for s in json.load(open('src/script.json'))['scenes']:
        n = 0
        for who, text, *own in s['lines']:
            name = own[0] if own else f"{s['id']}-{n}"; n += not own; clip = next(SRC.glob(name + ".*")); a = pcm(clip)
            level = np.array([np.sqrt(np.mean(a[k:k + 160].astype(float) ** 2)) for k in range(0, len(a) - 160, 160)])
            loud = np.flatnonzero(level > level.max() * 0.03); start, end = max(0, loud[0] / 100 - 0.04), min(len(a) / RATE, loud[-1] / 100 + 0.08)
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', clip, '-af', f"atrim={start}:{end},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,areverse,afade=t=in:d=0.04,areverse,apad=pad_dur=0.25,{SOUND[who]}", '-ac', '1', '-ar', '44100', '-b:a', '128k', OUT / f'{name}.mp3'], check=True)
            entry = {'length': round(end - start, 3)}
            if who == 'person':
                quiet = {'SIL', '+SPN+', '+NSN+'}; got = [(w, ps) for w, ps in align(a, text) if not all(p in quiet for p, _, _ in ps)]
                entry['sounds'] = [[re.sub(r'\d', '', p), round(x - start, 2), round(y - start, 2)] for _, ps in got for p, x, y in ps if p not in quiet]
                # stressed words: the loudest long words, at least 0.5 s apart
                loudness = sorted(((level[min(len(level) - 1, max(0, int(ps[0][1] * 100))):max(1, int(ps[-1][2] * 100) + 1)].max(), (ps[0][1] + ps[-1][2]) / 2 - start) for w, ps in got if len(ps) > 2), reverse=True); beats = []
                for _, t in loudness:
                    if len(beats) < 2 and all(abs(t - b) > 0.5 for b in beats): beats.append(round(float(t), 2))
                entry['beats'] = beats
            result[name] = entry; print(name, entry['length'], text)
    Path('src/voice.json').write_text('{\n' + ',\n'.join(f'  "{k}": {json.dumps(v)}' for k, v in result.items()) + '\n}\n')
main()
