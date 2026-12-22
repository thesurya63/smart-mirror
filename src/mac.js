// The Mac's screen: Claude, connected to the smart mirror and following the same conversation live.
import * as THREE from 'three';
import { smooth } from './util.js';
import { clock } from './screen.js';

const W = 1920, H = 1080, INK = '#151412', SOFT = '#5a574f', CLAY = '#d97757', GREEN = '#3f9c6b', LINE = '#e5e1d6';
const ACTIONS = { 'briefing-1': 'Checked calendar', 'briefing-3': 'Checked calendar', 'briefing-5': 'Checked health data', 'briefing-7': 'Checked weather',
  'email-0': 'Checked mail', 'email-2': 'Wrote a draft', 'email-4': 'Sent the reply and moved the demo' };

export function createMacScreen(timeline, typing, aniso) {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const x = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = aniso;
  const font = (size, weight) => { x.font = `${weight} ${size}px Screen`; };
  const text = (s, px, py, size, color = INK, weight = 400, align = 'left') => { font(size, weight); x.fillStyle = color; x.textAlign = align; x.fillText(s, px, py); };
  const box = (bx, by, w, h, r, fill, stroke) => { x.beginPath(); x.roundRect(bx, by, w, h, r); x.fillStyle = fill; x.fill(); if (stroke) { x.strokeStyle = stroke; x.lineWidth = 2; x.stroke(); } };
  const wrap = (s, size, width) => { font(size, 400); const out = ['']; for (const w of s.split(' ')) { const n = `${out.at(-1)} ${w}`.trim(); if (x.measureText(n).width > width && out.at(-1)) out.push(w); else out[out.length - 1] = n; } return out; };

  const feed = timeline.scenes.flatMap((s) => s.lines).flatMap((l) => {
    const rows = wrap(l.text, 31, 760), out = [];
    if (ACTIONS[l.id]) out.push({ at: l.start - 0.4, kind: 'action', rows: [ACTIONS[l.id]], h: 66 });
    out.push({ at: l.start + (l.speaker === 'person' ? 0.3 : 0), kind: l.speaker, rows, h: rows.length * 42 + (l.speaker === 'person' ? 62 : 40), line: l });
    return out;
  });

  function update(t) {
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#e9b796'); g.addColorStop(0.5, '#c98a78'); g.addColorStop(1, '#5d5877');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(0, 0, W, 40);
    text('Claude', 32, 29, 24, INK, 600); ['File', 'Edit', 'View', 'Window'].forEach((s, i) => text(s, 150 + i * 90, 29, 23)); text(`Tue 22 Dec  ${clock(t)}`, W - 32, 29, 23, INK, 500, 'right');

    // Window
    x.save(); x.shadowColor = 'rgba(30,15,10,0.45)'; x.shadowBlur = 60; x.shadowOffsetY = 20; box(90, 84, 1740, 930, 22, '#faf9f5'); x.restore();
    x.save(); x.beginPath(); x.roundRect(90, 84, 1740, 930, 22); x.clip();
    x.fillStyle = '#f0eee6'; x.fillRect(1230, 84, 600, 930);
    ['#ec6a5e', '#f4bf4f', '#61c554'].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(124 + i * 32, 118, 10, 0, 7); x.fill(); });
    text('Smart Mirror', 660, 128, 30, INK, 600, 'center'); x.fillStyle = LINE; x.fillRect(90, 152, 1140, 2);

    // Conversation, newest at the bottom
    x.save(); x.beginPath(); x.rect(90, 156, 1140, 730); x.clip();
    const seen = feed.filter((f) => t >= f.at);
    if (!seen.length) { text('Good morning', 660, 480, 64, INK, 500, 'center'); text('Listening for Chiku through the mirror', 660, 540, 31, SOFT, 400, 'center'); }
    let y = 868;
    for (const f of [...seen].reverse()) {
      const k = smooth((t - f.at) / 0.4); y -= f.h * k; if (y < 40) break;
      x.globalAlpha = k;
      if (f.kind === 'person') { font(31, 400); const w = Math.max(...f.rows.map((r) => x.measureText(r).width)) + 56; box(1180 - w, y + 6, w, f.rows.length * 42 + 30, 26, '#ebe7da'); f.rows.forEach((r, i) => text(r, 1208 - w, y + 53 + i * 42, 31)); }
      else if (f.kind === 'mirror') {
        const said = Math.min(1, (t - f.line.start) / (f.line.end - f.line.start)); let left = Math.ceil(said * f.line.text.length);
        x.fillStyle = CLAY; x.beginPath(); x.arc(150, y + 30, 11, 0, 7); x.fill();
        f.rows.forEach((r, i) => { text(r.slice(0, Math.max(0, left)), 184, y + 41 + i * 42, 31); left -= r.length + 1; });
      } else { text('\u2713', 184, y + 42, 27, GREEN, 600); text(f.rows[0], 216, y + 42, 27, SOFT); }
      x.globalAlpha = 1;
    }
    x.restore();
    box(140, 904, 1040, 76, 24, '#ffffff', LINE); {
      const note = typing.typed(t), caret = Math.floor(t * 1.8) % 2 === 0;
      if (note) { // what his fingers are typing; a long note shows its end
        font(28, 400); const wide = x.measureText(note).width, px = 176 - Math.max(0, wide - 950);
        x.save(); x.beginPath(); x.rect(170, 910, 980, 64); x.clip(); text(note, px, 952, 28); x.fillStyle = CLAY; if (caret) x.fillRect(px + wide + 4, 926, 3, 34); x.restore();
      } else text('Speak to the mirror, or type here', 176, 952, 28, '#a19d92');
    }

    // Connection panel
    text('Connected device', 1274, 152, 26, SOFT, 500); box(1274, 176, 512, 250, 24, '#ffffff', LINE);
    box(1312, 214, 150, 92, 10, '#0d2140', '#9a6a3c'); x.fillStyle = '#5cc8ff'; x.beginPath(); x.arc(1387, 260, 20 + 3 * Math.sin(t * 3), 0, 7); x.fill();
    text('Smart Mirror', 1488, 250, 34, INK, 600); x.fillStyle = GREEN; x.beginPath(); x.arc(1498, 282, 8, 0, 7); x.fill(); text('Connected', 1516, 292, 27, GREEN, 500);
    text('Raspberry Pi 4', 1312, 352, 27, SOFT); text('Runs on', 1312, 394, 27, SOFT); text('Claude', 1420, 394, 27, CLAY, 600);
    text('Can use', 1274, 484, 26, SOFT, 500);
    const active = seen.findLast((f) => f.kind === 'action'), now = active && t - active.at < 2.5 ? active.rows[0].toLowerCase() : '';
    [['Microphone', 'mic'], ['Camera', 'cam'], ['Calendar', 'calendar'], ['Mail', 'mail|draft|reply'], ['Health', 'health'], ['Weather', 'weather']].forEach(([n, key], i) => {
      const by = 506 + i * 74, talking = key === 'mic' && timeline.at(t).line?.speaker === 'person', on = talking || (now && new RegExp(key).test(now));
      box(1274, by, 512, 62, 16, on ? '#fbe9e0' : '#ffffff', on ? CLAY : LINE); text(n, 1304, by + 41, 28, INK, 500); text(on ? 'In use' : 'On', 1758, by + 41, 26, on ? CLAY : GREEN, 500, 'right');
    });
    x.restore();
    texture.needsUpdate = true;
  }
  update(0);
  return { texture, canvas, update };
}
