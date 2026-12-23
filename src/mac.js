// The Mac's screen: his own work, a finance dashboard. The note at the bottom is what his fingers type.
import * as THREE from 'three';
import { smooth } from './util.js';
import { clock } from './screen.js';

const W = 1920, H = 1080, INK = '#191919', SOFT = '#666666', LINE = '#e4e4e4', BLUE = '#257de0', ORANGE = '#f47230', GOOD = '#008a17';
// Invented figures, but they add up: December is the statement on the right, November is what the changes compare with
const MONTHS = [['Jul', 61, 44], ['Aug', 64, 45], ['Sep', 68, 47], ['Oct', 72, 48], ['Nov', 78, 50], ['Dec', 84.2, 51]];
const TILES = [['Revenue', '$84,200', '8%', true], ['Costs', '$51,000', '2%', false], ['Net profit', '$33,200', '19%', true], ['Cash in bank', '$218,400', '18%', true]];
const STATEMENT = [['Product sales', '52,600'], ['Services', '31,600'], ['Total revenue', '84,200', 1], ['Salaries', '31,400'], ['Rent', '8,200'], ['Marketing', '6,500'], ['Software', '4,900'], ['Total costs', '51,000', 1], ['Net profit', '33,200', 1]];

export function createMacScreen(timeline, typing, aniso) {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const x = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = aniso;
  const font = (size, weight) => { x.font = `${weight} ${size}px Screen`; };
  const text = (s, px, py, size, color = INK, weight = 400, align = 'left') => { font(size, weight); x.fillStyle = color; x.textAlign = align; x.fillText(s, px, py); };
  const box = (bx, by, w, h, r, fill, stroke) => { x.beginPath(); x.roundRect(bx, by, w, h, r); x.fillStyle = fill; x.fill(); if (stroke) { x.strokeStyle = stroke; x.lineWidth = 2; x.stroke(); } };
  const rule = (px, py, w, color = LINE) => { x.fillStyle = color; x.fillRect(px, py, w, 2); };

  function update(t) {
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#9fb8cf'); g.addColorStop(0.5, '#6f8fb0'); g.addColorStop(1, '#3f5877');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,0.4)'; x.fillRect(0, 0, W, 40);
    text('Finance', 32, 29, 24, INK, 600); ['File', 'Edit', 'View', 'Window'].forEach((s, i) => text(s, 156 + i * 90, 29, 23)); text(`Tue 22 Dec  ${clock(t)}`, W - 32, 29, 23, INK, 500, 'right');

    // Window
    x.save(); x.shadowColor = 'rgba(10,20,35,0.45)'; x.shadowBlur = 60; x.shadowOffsetY = 20; box(60, 72, 1800, 968, 22, '#f5f6f8'); x.restore();
    ['#ec6a5e', '#f4bf4f', '#61c554'].forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(98 + i * 32, 108, 10, 0, 7); x.fill(); });
    text('Finance dashboard', 220, 120, 34, INK, 600); text('December 2026', 1824, 120, 28, SOFT, 500, 'right');

    TILES.forEach(([name, value, change, good], i) => {
      const bx = 96 + i * 436; box(bx, 150, 420, 176, 18, '#ffffff', LINE);
      text(name, bx + 28, 194, 27, SOFT, 500); text(value, bx + 28, 256, 56, INK, 600);
      x.fillStyle = good ? GOOD : SOFT; x.beginPath(); x.moveTo(bx + 28, 302); x.lineTo(bx + 38, 286); x.lineTo(bx + 48, 302); x.fill();
      text(`${change} from November`, bx + 58, 303, 25, SOFT);
    });

    // Revenue and costs, month by month
    box(96, 344, 1060, 536, 18, '#ffffff', LINE); text('Revenue and costs', 124, 394, 30, INK, 600); text('$ thousand', 124, 430, 24, SOFT);
    [['Revenue', BLUE, 830], ['Costs', ORANGE, 1000]].forEach(([n, c, px]) => { box(px, 374, 22, 22, 5, c); text(n, px + 32, 394, 26, INK, 500); });
    const base = 822, scale = 3.6;
    [0, 25, 50, 75, 100].forEach((v) => { rule(190, base - v * scale, 938, v ? '#ededed' : '#bdbdbd'); text(String(v), 174, base - v * scale + 9, 24, SOFT, 400, 'right'); });
    MONTHS.forEach(([m, income, cost], i) => {
      const mx = 212 + i * 154;
      [[income, BLUE], [cost, ORANGE]].forEach(([v, c], j) => { x.beginPath(); x.roundRect(mx + j * 54, base - v * scale, 52, v * scale, [5, 5, 0, 0]); x.fillStyle = c; x.fill(); });
      text(m, mx + 53, 860, 26, i === 5 ? INK : SOFT, i === 5 ? 600 : 400, 'center');
    });
    text('84', 212 + 5 * 154 + 26, base - 84.2 * scale - 10, 25, INK, 600, 'center'); text('51', 212 + 5 * 154 + 80, base - 51 * scale - 10, 25, INK, 600, 'center');

    // The statement; the row he is checking is marked
    box(1172, 344, 652, 536, 18, '#ffffff', LINE); text('Income statement', 1200, 394, 30, INK, 600); text('$', 1796, 394, 26, SOFT, 500, 'right');
    const step = t / 2.4, row = (n) => ((Math.floor(n) % STATEMENT.length) + STATEMENT.length) % STATEMENT.length, at = row(step), before = row(step - 1), k = smooth((step % 1) / 0.12);
    const ry = (i) => 412 + i * 50.5, my = before > at ? ry(at) : ry(before) + (ry(at) - ry(before)) * k;
    box(1186, my, 624, 48, 10, '#e6f0fc');
    STATEMENT.forEach(([n, v, total], i) => { if (total) rule(1200, ry(i) - 1, 596, '#cfcfcf'); text(n, 1200, ry(i) + 34, 27, INK, total ? 600 : 400); text(v, 1796, ry(i) + 34, 27, INK, total ? 600 : 400, 'right'); });

    // His note
    box(96, 898, 1728, 114, 18, '#ffffff', LINE); text('Note', 124, 938, 24, SOFT, 500); {
      const note = typing.typed(t), caret = Math.floor(t * 1.8) % 2 === 0; font(30, 400);
      const wide = x.measureText(note).width, px = 124 - Math.max(0, wide - 1640);
      x.save(); x.beginPath(); x.rect(120, 946, 1680, 60); x.clip();
      if (note) text(note, px, 984, 30); else text('Add a note', 124, 984, 30, '#8a8a8a');
      if (note && caret) { x.fillStyle = BLUE; x.fillRect(px + wide + 4, 956, 3, 36); } x.restore();
    }
    texture.needsUpdate = true;
  }
  update(0);
  return { texture, canvas, update };
}
