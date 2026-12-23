// Flat graphics over the picture: part names, and the flash of light between the room and the inside view.
import * as THREE from 'three';
import { smooth } from './util.js';

export function createOverlay(stage, { dive, surface }, duration) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 1600 900'); svg.id = 'overlay'; svg.setAttribute('aria-hidden', 'true'); stage.append(svg);
  const p = new THREE.Vector3();
  return {
    update(t, camera, labels) {
      let out = '';
      for (const l of labels) {
        const a = smooth((t - l.when[0]) / 0.45) * (1 - smooth((t - l.when[1] + 0.3) / 0.3));
        if (a <= 0) continue;
        p.copy(l.at()).project(camera);
        const x = (p.x + 1) * 800, y = (1 - p.y) * 450, ex = x + l.to[0] * a, ey = y + l.to[1] * a, s = l.left ? -1 : 1, tx = ex + s * 74;
        out += `<g opacity="${a.toFixed(3)}"><circle cx="${x}" cy="${y}" r="7" fill="#fff"/><circle cx="${x}" cy="${y}" r="13" fill="none" stroke="#fff" stroke-width="2" opacity=".6"/>`
          + `<path d="M${x} ${y}L${ex} ${ey}h${s * 60}" fill="none" stroke="#fff" stroke-width="2.5"/>`
          + `<text x="${tx}" y="${ey + (l.note ? 2 : 12)}" text-anchor="${l.left ? 'end' : 'start'}" class="name">${l.title}</text><text x="${tx}" y="${ey + 36}" text-anchor="${l.left ? 'end' : 'start'}" class="note">${l.note}</text></g>`;
      }
      const flash = (c) => Math.max(0, 1 - Math.abs(t - c) / 0.55), f = Math.max(smooth(flash(dive)), smooth(flash(surface)));
      if (f > 0) out += `<rect width="1600" height="900" fill="#cfeeff" opacity="${f.toFixed(3)}"/>`;
      const dark = smooth((t - duration + 1.1) / 0.95);   // the film ends in black
      if (dark > 0) out += `<rect width="1600" height="900" opacity="${dark.toFixed(3)}"/>`;
      svg.innerHTML = out;
    },
  };
}
