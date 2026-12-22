// What the smart mirror's monitor shows: a home screen with time and weather, and an AI assistant that
// wakes when he speaks. Drawn on a canvas, purely from film time.
import * as THREE from 'three';
import { rng, smooth } from './util.js';

const W = 1920, H = 1080, TAU = Math.PI * 2;
const INK = '#f3f6fb', DIM = 'rgba(226,234,246,0.66)', CARD = 'rgba(255,255,255,0.085)', EDGE = 'rgba(255,255,255,0.14)';
const BLUE = '#5cc8ff', MINT = '#6ff0c8', SUNNY = '#ffc94d', VIOLET = '#9b8cff';
const START_MINUTE = 7 * 60 + 42;            // the film opens at 7:42 in the morning
const DATE = 'Tuesday, 22 December';

export const clock = (t) => { const m = Math.floor(START_MINUTE + t / 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };

export async function createScreen(timeline, aniso) {
  await Promise.all([['Light', 300], ['Regular', 400], ['Medium', 500], ['SemiBold', 600]].map(async ([n, weight]) => {
    document.fonts.add(await new FontFace('Screen', `url(fonts/Inter-${n}.otf)`, { weight }).load());
  }));
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const x = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = aniso;

  const lines = timeline.scenes.flatMap((s) => s.lines);
  const byId = Object.fromEntries(lines.map((l) => [l.id, l]));
  const wakeAt = lines[0].start;

  // ---- Drawing helpers
  const text = (s, px, py, size, { weight = 400, color = INK, align = 'left' } = {}) => {
    x.font = `${weight} ${size}px Screen`; x.fillStyle = color; x.textAlign = align; x.textBaseline = 'alphabetic'; x.fillText(s, px, py);
  };
  const box = (bx, by, w, h, r = 34, fill = CARD) => {
    x.beginPath(); x.roundRect(bx, by, w, h, r); x.fillStyle = fill; x.fill(); x.strokeStyle = EDGE; x.lineWidth = 2; x.stroke();
  };
  const wrap = (s, size, width, weight = 400) => {
    x.font = `${weight} ${size}px Screen`;
    const out = ['']; for (const w of s.split(' ')) {
      const next = (out.at(-1) + ' ' + w).trim();
      if (x.measureText(next).width > width && out.at(-1)) out.push(w); else out[out.length - 1] = next;
    }
    return out;
  };
  const sun = (cx, cy, r, t) => {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r * 2.4); g.addColorStop(0, 'rgba(255,201,77,0.45)'); g.addColorStop(1, 'rgba(255,201,77,0)');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r * 2.4, 0, TAU); x.fill();
    x.fillStyle = SUNNY; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
    x.strokeStyle = SUNNY; x.lineWidth = r * 0.17; x.lineCap = 'round';
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + t * 0.15; x.beginPath(); x.moveTo(cx + Math.cos(a) * r * 1.4, cy + Math.sin(a) * r * 1.4); x.lineTo(cx + Math.cos(a) * r * 1.75, cy + Math.sin(a) * r * 1.75); x.stroke(); }
  };
  const ring = (cx, cy, r, amount, color, label, unit) => {
    x.lineWidth = 22; x.lineCap = 'round';
    x.strokeStyle = 'rgba(255,255,255,0.12)'; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.stroke();
    x.strokeStyle = color; x.beginPath(); x.arc(cx, cy, r, -TAU / 4, -TAU / 4 + TAU * amount); x.stroke();
    text(label, cx, cy + 16, 62, { weight: 600, align: 'center' }); text(unit, cx, cy + 62, 32, { color: DIM, align: 'center' });
  };
  const title = (s) => text(s, 860, 250, 40, { weight: 500, color: DIM });
  const row = (i, k, time, what, color, note) => {
    const a = smooth(k * 2.2 - i * 0.35), y = 292 + i * 138;
    x.save(); x.globalAlpha *= a; x.translate((1 - a) * 40, 0);
    box(860, y, 960, 118); x.fillStyle = color; x.beginPath(); x.roundRect(884, y + 26, 9, 66, 5); x.fill();
    text(time, 922, y + 74, 42, { weight: 600 }); text(what, 1170, y + 74, 42);
    if (note) text(note, 1784, y + 72, 32, { color, align: 'right', weight: 500 });
    x.restore();
  };


  // ---- Pages. Each appears as the assistant starts the line it belongs to; k runs 0 to 1 as it arrives.
  const PLAN = [['10:00 AM', 'Team call', BLUE], ['3:00 PM', 'Client demo', VIOLET], ['6:00 PM', 'Gym', MINT], ['8:00 PM', 'Dinner with family', SUNNY]];
  const today = (t) => {
    text(clock(t), 850, 500, 270, { weight: 300 }); text(DATE, 866, 580, 48, { color: DIM });
    sun(916, 745, 44, t); text('29°', 1010, 772, 88, { weight: 500 }); text('Sunny', 1180, 768, 48, { color: DIM });
  };
  const step = (i, k, name, note, color) => {
    const a = smooth(k * 3 - i * 0.7), cx = 1010 + i * 330;
    x.save(); x.globalAlpha *= a;
    x.fillStyle = color; x.beginPath(); x.arc(cx, 440, 82, 0, TAU); x.fill();
    text(String(i + 1), cx, 466, 74, { weight: 600, color: '#08111f', align: 'center' });
    text(name, cx, 605, 46, { weight: 600, align: 'center' }); text(note, cx, 658, 32, { color: DIM, align: 'center' });
    if (i < 2) { x.strokeStyle = DIM; x.lineWidth = 6; x.beginPath(); x.moveTo(cx + 112, 440); x.lineTo(cx + 212, 440); x.moveTo(cx + 192, 422); x.lineTo(cx + 212, 440); x.lineTo(cx + 192, 458); x.stroke(); }
    x.restore();
  };
  const fact = (name, note) => () => { text(name, 860, 450, 104, { weight: 600 }); wrap(note, 48, 940).forEach((l, i) => text(l, 864, 540 + i * 64, 48, { color: DIM })); };
  const mail = (head, who, body, color, button) => {
    box(860, 230, 960, 560, 40);
    x.fillStyle = color; x.beginPath(); x.arc(950, 326, 46, 0, TAU); x.fill(); text(who[0], 950, 344, 50, { weight: 600, color: '#08111f', align: 'center' });
    text(head, 1024, 312, 32, { color: DIM }); text(who, 1024, 358, 44, { weight: 600 });
    wrap(body, 54, 850).forEach((l, i) => text(l, 912, 486 + i * 76, 54));
    if (button) { box(912, 680, 220, 78, 39, color); text(button, 1022, 732, 38, { weight: 600, color: '#08111f', align: 'center' }); }
  };
  const PAGES = {
    'wake-1': today,
    'briefing-1': (t, k) => { title('Meetings today'); PLAN.slice(0, 2).forEach((p, i) => row(i, k, ...p)); },
    'briefing-3': (t, k) => { title('Your day'); PLAN.forEach((p, i) => row(i, i < 2 ? 1 : k, ...p)); },
    'briefing-5': (t, k) => {
      title('Your health');
      ring(1070, 480, 150, 7 / 8 * smooth(k), VIOLET, '7 h', 'sleep'); ring(1490, 480, 150, 0.62 * smooth(k), MINT, '6,200', 'steps');
      box(860, 700, 960, 104); text('Drink some water', 912, 766, 42, { weight: 500, color: BLUE });
    },
    'briefing-7': (t, k) => {
      title('Weather now'); sun(980, 440, 84, t); text('29°', 1170, 502, 200, { weight: 300 }); text('Sunny', 1540, 440, 58, { weight: 500 }); text('Light clothes', 1540, 506, 40, { color: DIM });
      ['9 AM', '12 PM', '3 PM', '6 PM'].forEach((h, i) => {
        const a = smooth(k * 2.4 - i * 0.3), bx = 860 + i * 244; x.save(); x.globalAlpha *= a;
        box(bx, 640, 224, 164); text(h, bx + 112, 696, 34, { color: DIM, align: 'center' }); text(['29°', '31°', '32°', '29°'][i], bx + 112, 768, 56, { weight: 500, align: 'center' }); x.restore();
      });
    },
    'email-0': () => mail('Email from', 'Anil', 'Can we move the demo to 4 PM today?', SUNNY),
    'email-2': () => mail('Draft reply to', 'Anil', 'Hi Anil, 4 PM works. See you then.', BLUE, 'Send'),
    'email-4': (t, k) => {
      const a = smooth(k * 1.6);
      x.strokeStyle = MINT; x.lineWidth = 12; x.lineCap = 'round'; x.beginPath(); x.arc(930, 262, 52, -TAU / 4, -TAU / 4 + TAU * a); x.stroke();
      if (a > 0.6) { x.beginPath(); x.moveTo(906, 264); x.lineTo(924, 282); x.lineTo(956, 244); x.stroke(); }
      text('Sent', 1010, 282, 62, { weight: 600 });
      x.save(); x.translate(0, 80); row(0, 1, ...PLAN[0]); row(1, k, '4:00 PM', 'Client demo', VIOLET, 'Moved from 3'); x.restore();
    },
    'how-1': (t, k) => { step(0, k, 'You speak', 'I listen', BLUE); step(1, k, 'Claude thinks', 'finds the answer', VIOLET); step(2, k, 'I show it', 'and say it', MINT); },
    'how-3': (t) => {
      for (let i = 0; i < 3; i++) { const p = (t * 0.6 + i / 3) % 1; x.strokeStyle = `rgba(92,200,255,${(1 - p) * 0.8})`; x.lineWidth = 8; x.beginPath(); x.arc(1340, 450, 60 + p * 170, 0, TAU); x.stroke(); }
      x.fillStyle = BLUE; x.beginPath(); x.arc(1340, 450, 54, 0, TAU); x.fill(); text('Touch here', 1340, 760, 56, { weight: 600, align: 'center' });
      const hit = (t - timeline.cues.touch) / 0.9;           // light spreads from the fingertip
      if (hit > 0) { x.save(); x.globalAlpha = Math.min(1, hit * 2); const g = x.createRadialGradient(1340, 450, 0, 1340, 450, 60 + hit * 1500); g.addColorStop(0, '#d8f4ff'); g.addColorStop(0.6, 'rgba(92,200,255,0.65)'); g.addColorStop(1, 'rgba(92,200,255,0)'); x.fillStyle = g; x.fillRect(-100, 0, W + 200, H); x.restore(); }
    },
    'inside-0': today,
    'inside-1': (t, k) => { title('Your day'); PLAN.forEach((p, i) => row(i, k, p[0] === '3:00 PM' ? '4:00 PM' : p[0], p[1], p[2])); },
    'inside-2': fact('Camera and mic', 'They let me see and hear you'),
    'inside-3': fact('Raspberry Pi', 'The computer that runs my program'),
    'inside-4': fact('Claude', 'The AI model. It reads your calendar, mail and health data, then answers'),
    'inside-5': fact('Speaker', 'My voice'),
    'goodbye-1': today,
  };
  const pages = lines.filter((l) => PAGES[l.id]).map((l) => ({ at: l.start - 0.1, draw: PAGES[l.id] }));
  pages.push({ at: timeline.cues.surface, draw: today }); pages.sort((a, b) => a.at - b.at);

  // ---- The assistant: a living ball of light
  const r = rng(77), blobs = Array.from({ length: 7 }, (_, i) => ({ a: r() * TAU, s: (0.35 + r() * 0.5) * (i % 2 ? 1 : -1), d: 0.2 + r() * 0.35, c: [BLUE, VIOLET, MINT, '#ff8fc7'][i % 4], z: 0.55 + r() * 0.35 }));
  const level = (l, t) => l ? smooth((t - l.start) / 0.2) * (1 - smooth((t - l.end + 0.15) / 0.3)) : 0;
  const wobble = (t) => 0.5 + 0.28 * Math.sin(t * 13.1) + 0.22 * Math.sin(t * 21.7 + 1.3);
  function assistant(cx, cy, size, t, speak, hear) {
    const R = size * (1 + 0.03 * Math.sin(t * 1.7) + speak * 0.1 * wobble(t));
    const glow = x.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 2.1); glow.addColorStop(0, `rgba(92,170,255,${0.34 + 0.25 * speak})`); glow.addColorStop(1, 'rgba(92,170,255,0)');
    x.fillStyle = glow; x.beginPath(); x.arc(cx, cy, R * 2.1, 0, TAU); x.fill();
    for (let i = 0; i < 3; i++) if (hear > 0) { const p = (t * 0.7 + i / 3) % 1; x.strokeStyle = `rgba(111,240,200,${hear * (1 - p) * 0.7})`; x.lineWidth = size * 0.03; x.beginPath(); x.arc(cx, cy, R * (1.08 + p * 0.65), 0, TAU); x.stroke(); }
    x.save(); x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.clip();
    x.fillStyle = '#0c1c46'; x.fillRect(cx - R, cy - R, R * 2, R * 2);
    x.globalCompositeOperation = 'lighter';
    for (const b of blobs) {
      const a = b.a + t * b.s * (1 + speak * 0.4), d = R * (b.d + 0.18 * speak * wobble(t + b.a)), bx = cx + Math.cos(a) * d, by = cy + Math.sin(a * 1.3) * d;
      const g = x.createRadialGradient(bx, by, 0, bx, by, R * b.z); g.addColorStop(0, b.c + '78'); g.addColorStop(1, b.c + '00'); x.fillStyle = g; x.fillRect(cx - R, cy - R, R * 2, R * 2);
    }
    x.globalCompositeOperation = 'source-over';
    const s = x.createRadialGradient(cx - R * 0.35, cy - R * 0.45, 0, cx - R * 0.35, cy - R * 0.45, R * 0.8); s.addColorStop(0, 'rgba(255,255,255,0.5)'); s.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = s; x.fillRect(cx - R, cy - R, R * 2, R * 2); x.restore();
  }

  function home(t, a) {
    x.save(); x.globalAlpha = a;
    text(clock(t), 110, 480, 360, { weight: 300 }); text(DATE, 132, 590, 58, { color: DIM });
    sun(1400, 350, 80, t); text('29°', 1560, 402, 150, { weight: 400 }); text('Sunny', 1564, 476, 48, { color: DIM });
    [['Next', '10:00 AM', 'Team call', BLUE], ['Sleep', '7 h', 'last night', VIOLET], ['Steps', '6,200', 'yesterday', MINT]].forEach(([n, v, s, c], i) => {
      const bx = 110 + i * 440; box(bx, 760, 410, 210); text(n, bx + 36, 818, 34, { color: c, weight: 600 }); text(v, bx + 36, 888, 60, { weight: 500 }); text(s, bx + 36, 936, 34, { color: DIM });
    });
    x.restore();
  }

  const state = { speak: 0, hear: 0, idle: 1 };
  function update(t) {
    const bg = x.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#0b1730'); bg.addColorStop(0.55, '#0d2140'); bg.addColorStop(1, '#1b1c44');
    x.globalAlpha = 1; x.fillStyle = bg; x.fillRect(0, 0, W, H);
    const awake = smooth((t - wakeAt - 0.1) / 0.8);
    const line = lines.find((l) => t >= l.start && t < l.end) ?? null, prev = lines.findLast((l) => t >= l.start) ?? null;
    const speak = line?.speaker === 'mirror' ? level(line, t) : 0, hear = line?.speaker === 'person' ? level(line, t) : 0;

    if (awake < 1) home(t, 1 - awake);
    if (awake > 0) {
      x.save(); x.globalAlpha = awake;
      text(clock(t), 100, 116, 56, { weight: 600 }); text(DATE, 262, 114, 40, { color: DIM });
      sun(1552, 98, 20, t); text('29° Sunny', 1820, 114, 44, { weight: 500, align: 'right' });
      x.restore();
      // Pages cross-fade
      const n = pages.findLastIndex((p) => t >= p.at);
      for (const i of [n - 1, n]) if (pages[i]) {
        const p = pages[i], arrive = smooth((t - p.at) / 0.5), leave = i < n ? smooth((t - pages[n].at) / 0.3) : 0;
        if (leave >= 1) continue;
        x.save(); x.globalAlpha = arrive * (1 - leave); x.translate((1 - arrive) * 60 - leave * 60, 0); p.draw(t, Math.min(1, (t - p.at) / 1.4)); x.restore();
      }
      if (prev) {
        const said = line === prev ? (t - prev.start) / (prev.end - prev.start) : 1, words = prev.text.split(' ');
        x.save(); x.globalAlpha = awake;
        text(hear ? 'Listening' : speak ? 'Speaking' : 'Ready', 430, 800, 38, { color: hear ? MINT : DIM, weight: 500, align: 'center' });
        // The whole line holds its place; words light up as they are said
        const full = prev.speaker === 'person' ? `\u201c${prev.text}\u201d` : prev.text, spoken = Math.ceil(said * words.length + 0.4);
        x.font = '500 48px Screen';
        const left = (W - x.measureText(full).width) / 2, color = prev.speaker === 'person' ? MINT : INK;
        full.split(' ').forEach((w, i, all) => {
          x.globalAlpha = awake * (i < spoken ? 1 : 0.22);
          text(w, left + x.measureText(all.slice(0, i).join(' ') + (i ? ' ' : '')).width, 950, 48, { color, weight: 500 });
        });
        x.restore();
      }
    }
    // Asleep, the assistant waits small in the corner; awake, it takes the left side
    assistant(1670 + (430 - 1670) * awake, 865 + (490 - 865) * awake, 70 + 125 * awake, t, speak, hear);
    // Light bar along the bottom edge, as on a home speaker
    const on = Math.max(speak, hear);
    if (on > 0) {
      const g = x.createLinearGradient(0, 0, W, 0), c = hear ? MINT : BLUE, m = 0.5 + 0.18 * Math.sin(t * 2.4);
      g.addColorStop(0, c + '00'); g.addColorStop(m, c); g.addColorStop(1, c + '00');
      x.globalAlpha = on * (0.7 + 0.3 * wobble(t)); x.fillStyle = g; x.fillRect(0, H - 18, W, 18); x.globalAlpha = 1;
    }
    text('Runs on Claude', 1820, 1030, 30, { color: DIM, align: 'right' });
    Object.assign(state, { speak: speak * (0.55 + 0.45 * wobble(t)), hear: hear * (0.55 + 0.45 * wobble(t)), idle: 1 - Math.max(speak, hear) });
    texture.needsUpdate = true;
  }
  update(0);
  return { texture, canvas, update, state };
}
