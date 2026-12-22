"""Records every line of src/script.json with ElevenLabs: python tools/record-voices.py <folder> [line ids...]
The key is never in the code: the cloud environment adds it to requests, or set ELEVENLABS_API_KEY when running elsewhere."""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

out, only = Path(sys.argv[1]), set(sys.argv[2:]); out.mkdir(parents=True, exist_ok=True)
VOICES = {  # both are ElevenLabs' own voices, so the free plan can use them
    'person': ('bIHbv24MWmeRgasZH58o', {'stability': 0.45, 'similarity_boost': 0.8, 'style': 0.15, 'speed': 0.95}),   # Will
    'mirror': ('EXAVITQu4vr4xnSDxMaL', {'stability': 0.6, 'similarity_boost': 0.8, 'style': 0.0, 'speed': 0.95})}      # Sarah
SAY = [('6,200', 'six thousand two hundred'), ('Chiku', 'Cheekoo'), ('Anil', 'Aneel'), ('4 PM', 'four P M'), ('29', 'twenty-nine')]
lines = [(f"{s['id']}-{i}", who, text) for s in json.load(open('src/script.json'))['scenes'] for i, (who, text) in enumerate(s['lines'])]

def record(n):
    name, who, text = lines[n]; voice, settings = VOICES[who]
    for a, b in SAY: text = text.replace(a, b)
    body = {'text': text, 'model_id': 'eleven_multilingual_v2', 'voice_settings': settings, 'seed': 7, 'language_code': None}
    body = {k: v for k, v in body.items() if v is not None}
    cmd = ['curl', '-sS', '-m', '60', '-w', '%{http_code}', '-o', str(out / f'{name}.mp3'), '-H', 'content-type: application/json', '--data-binary', json.dumps(body)]
    if os.environ.get('ELEVENLABS_API_KEY'): cmd += ['-H', 'xi-api-key: ' + os.environ['ELEVENLABS_API_KEY']]
    code = subprocess.run([*cmd, f'https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_128'], capture_output=True, text=True).stdout
    if code != '200': print(name, code, (out / f'{name}.mp3').read_text(errors='replace')[:300]); (out / f'{name}.mp3').rename(out / f'{name}.error'); return False
    return True

with ThreadPoolExecutor(2) as pool:  # the free plan allows two at a time
    done = list(pool.map(record, [n for n, l in enumerate(lines) if not only or l[0] in only]))
print(f'{sum(done)} of {len(done)} lines recorded'); sys.exit(not all(done))
