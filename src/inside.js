// The inside view: a clean studio where the mirror comes apart and each part is shown as it is named.
import * as THREE from 'three';
import { BUILD, STAND, createMirror } from './mirror.js';
import { createPi } from './pi.js';
import { rounded } from './shapes.js';
import { smooth } from './util.js';

const V = THREE.Vector3, lerp = THREE.MathUtils.lerp;

export function createInside(timeline, picture, materials, environment) {
  const scene = new THREE.Scene(), BACK = 0x2c3f63;
  scene.environment = environment; scene.environmentIntensity = 0.75;
  scene.background = new THREE.Color(BACK); scene.fog = new THREE.Fog(BACK, 3.2, 8);
  const std = (o) => new THREE.MeshStandardMaterial(o);

  const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 96).rotateX(-Math.PI / 2), std({ color: 0x3a4c70, roughness: 0.55 }));
  floor.receiveShadow = true; scene.add(floor);
  const lamp = (color, power, pos, shadow) => {
    const l = new THREE.DirectionalLight(color, power); l.position.set(...pos); l.target.position.set(0, 1.2, 0);
    if (shadow) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); Object.assign(l.shadow.camera, { left: -1.3, right: 1.3, top: 1.5, bottom: -1.5, near: 0.5, far: 8 }); l.shadow.bias = -0.0002; l.shadow.normalBias = 0.004; l.shadow.radius = 4; }
    scene.add(l, l.target);
  };
  lamp(0xfff0dc, 2.6, [1.8, 3.6, 2.6], true); lamp(0xffe9cf, 2.1, [1.2, 2.6, -3]); lamp(0x7fb4ff, 1.6, [-3, 1.8, -0.6]);

  // A second copy of the same mirror, with plain studio materials
  const device = createMirror(Object.fromEntries(Object.entries(materials).map(([k, m]) => [k, m.clone()])), picture);
  device.group.position.set(0, 0, 0); scene.add(device.group);
  const front = device.front, y = STAND.centre, [, ih] = BUILD.inside;
  const pieces = {};
  device.group.traverse((o) => { if (o.isMesh) (pieces[o.userData.part] ??= []).push({ o, home: o.position.clone() }); });
  pieces.speaker[0].o.visible = false;
  const shell = std({ color: 0x3b3f47, roughness: 0.38, metalness: 0.2 });       // lighter than in the room, to read on dark blue
  pieces.webcam.forEach(({ o }, i) => { if (i < 2) o.material = shell; });
  const group = (list, x, py, z) => { const g = new THREE.Group(); g.position.set(x, py, z); g.add(...list); front.add(g); return g; };
  const add = (geo, mat, x, py, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, py, z); m.castShadow = m.receiveShadow = true; return m; };

  // Webcam: glass eye and microphone holes
  const camY = y + ih / 2 + BUILD.plank[1] + 0.027, camZ = BUILD.plank[0] - 0.0005, camera = [];
  camera.push(add(new THREE.SphereGeometry(0.0085, 32, 16, 0, 7, 0, 0.75).rotateX(Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x0b1424, roughness: 0.02, clearcoat: 1, metalness: 0.2 }), 0, camY, camZ - 0.0045));
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) camera.push(add(new THREE.CircleGeometry(0.0011, 16), std({ color: 0x9aa4b2, roughness: 0.6 }), s * (0.019 + i * 0.0045), camY, camZ - 0.0008));
  camera.push(add(new THREE.CircleGeometry(0.0013, 16), std({ color: 0, emissive: 0x4cc2ff, emissiveIntensity: 6 }), 0, camY + 0.0118, camZ - 0.0007));
  for (const o of camera) { front.add(o); pieces.webcam.push({ o, home: o.position.clone() }); }

  // Computer, facing backwards between the two bars
  const pi = createPi(), piHome = new V(0, y + 0.045, 0.014);
  pi.group.rotation.y = Math.PI; pi.group.position.copy(piHome); front.add(pi.group);

  // Speaker box with two cones, facing backwards when shown
  const cone = (x) => [add(new THREE.TorusGeometry(0.0165, 0.0018, 12, 48), std({ color: 0x9a9fa8, metalness: 0.7, roughness: 0.35 }), x, 0, 0.0155),
    add(new THREE.ConeGeometry(0.0155, 0.007, 48, 1, true).rotateX(-Math.PI / 2), std({ color: 0x2a2c31, roughness: 0.7, side: THREE.DoubleSide }), x, 0, 0.0128),
    add(new THREE.SphereGeometry(0.006, 24, 12), std({ color: 0xa9aeb8, metalness: 0.6, roughness: 0.3 }), x, 0, 0.0105)];
  const cones = [...cone(-0.025), ...cone(0.025)], spkHome = new V(0, y - ih / 2 + 0.024, 0.016);
  const speaker = group([add(rounded(0.1, 0.042, 0.03, 0.006, { step: 0.01 }), std({ color: 0x4a4e57, roughness: 0.5 }), 0, 0, 0), ...cones], ...spkHome.toArray());
  speaker.rotation.y = Math.PI;
  const waves = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 96), new THREE.MeshBasicMaterial({ color: 0x5cc8ff, transparent: true, side: THREE.DoubleSide, depthWrite: false })); front.add(m); return m; });

  // Cables are redrawn as the parts move
  const rubber = std({ color: 0x2b2e35, roughness: 0.5 });
  const cables = [0.0022, 0.0018, 0.0014].map(() => { const m = new THREE.Mesh(new THREE.BufferGeometry(), rubber); m.castShadow = true; m.frustumCulled = false; front.add(m); return m; });
  const hdmiPlug = add(rounded(0.021, 0.011, 0.03, 0.003, { step: 0.02 }), std({ color: 0x3a3e46, roughness: 0.5 }), 0, 0, 0); front.add(hdmiPlug);
  const plug = new THREE.MeshBasicMaterial({ color: 0x8fdcff, transparent: true, depthWrite: false });
  const pulses = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 16, 12), plug); front.add(m); return m; });

  // The AI: the same ball of light that lives on the screen, fed by three cards
  const orb = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { picture: { value: picture }, fade: { value: 0 } },
    vertexShader: 'varying vec2 p; void main(){ p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D picture; uniform float fade; varying vec2 p; void main(){ float d = length(p);
      vec3 c = texture2D(picture, vec2((430.0 + p.x * 330.0) / 1920.0, 1.0 - (490.0 - p.y * 330.0) / 1080.0)).rgb;
      gl_FragColor = vec4(c * 1.9, fade * (1.0 - smoothstep(0.6, 0.86, d))); }` }));
  scene.add(orb);
  const cards = [['Calendar', '#5cc8ff', '10:00  Team call'], ['Mail', '#ffc94d', 'Anil: move the demo?'], ['Health', '#6ff0c8', '7 h sleep']].map(([name, col, note]) => {
    const c = document.createElement('canvas'); c.width = 640; c.height = 220; const x = c.getContext('2d');
    x.fillStyle = '#22365c'; x.strokeStyle = col; x.lineWidth = 5; x.beginPath(); x.roundRect(5, 5, 630, 210, 44); x.fill(); x.stroke();
    x.fillStyle = col; x.beginPath(); x.arc(92, 110, 44, 0, 7); x.fill();
    x.fillStyle = '#fff'; x.font = '600 60px Screen'; x.fillText(name, 166, 102); x.fillStyle = '#c9d6ea'; x.font = '400 38px Screen'; x.fillText(note, 168, 160);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })); scene.add(s); return s;
  });

  // ---- Timing
  const L = timeline.scene('inside').lines.filter((l) => l.speaker === 'mirror'), { dive, surface } = timeline.cues;
  const during = (i, t, lead = 0.5, out = 0.4) => smooth((t - L[i].start + lead) / 0.7) * (1 - smooth((t - L[i].end - 0.5 + out) / 0.4));
  // Camera, as a turn round the mirror (degrees from the front), distance, height and what it looks at
  const shots = [
    { t: dive, a: 42, r: 2.75, h: 1.6, look: [0, 0.98, 0], fov: 34 },
    { t: L[0].end - 0.4, a: 26, r: 2.3, h: 1.6, look: [0, 1.05, 0], fov: 34 },
    { t: L[1].start + 0.5, a: 17, r: 1.5, h: 1.52, look: [0.02, 1.43, 0.08], fov: 30 }, { t: L[1].end, a: 9, r: 1.42, h: 1.5, look: [0.02, 1.43, 0.08], fov: 30 },
    { t: L[2].start + 0.6, a: 24, r: 0.5, h: 1.76, look: [0.0, 1.71, 0.06], fov: 26 }, { t: L[2].end, a: 10, r: 0.48, h: 1.75, look: [0.0, 1.71, 0.06], fov: 26 },
    { t: L[3].start + 0.8, a: 160, r: 0.86, h: 1.6, look: [-0.035, 1.475, -0.36], fov: 24 }, { t: L[3].end, a: 168, r: 0.82, h: 1.58, look: [-0.035, 1.475, -0.36], fov: 24 },
    { t: L[4].start + 1, a: 158, r: 1.3, h: 1.64, look: [0, 1.54, -0.34], fov: 34 }, { t: L[4].end, a: 150, r: 1.3, h: 1.64, look: [0, 1.54, -0.34], fov: 34 },
    { t: L[5].start + 1.4, a: 146, r: 1.5, h: 1.66, look: [0, 1.4, -0.05], fov: 34 },
    { t: L[5].start + 2.9, a: 160, r: 0.95, h: 1.5, look: [0, 1.33, -0.25], fov: 28 }, { t: surface, a: 168, r: 0.85, h: 1.46, look: [0, 1.33, -0.25], fov: 28 },
  ];
  function aim(cam, t) {
    let i = shots.findLastIndex((s) => t >= s.t); i = Math.min(Math.max(i, 0), shots.length - 2);
    const p = shots[i], q = shots[i + 1], raw = THREE.MathUtils.clamp((t - p.t) / (q.t - p.t), 0, 1);
    // Ease moves between parts; let the slow drift on a part run gently
    const k = raw * raw * (3 - 2 * raw), a = THREE.MathUtils.degToRad(lerp(p.a, q.a, k)), bulge = Math.abs(q.a - p.a) > 90 ? Math.sin(k * Math.PI) * 0.5 : 0, r = lerp(p.r, q.r, k) + bulge;
    cam.position.set(Math.sin(a) * r, lerp(p.h, q.h, k), Math.cos(a) * r);
    cam.fov = lerp(p.fov, q.fov, k); cam.lookAt(new V(...p.look).lerp(new V(...q.look), k)); cam.updateProjectionMatrix();
  }
  const move = (part, x, py, z) => pieces[part].forEach(({ o, home }) => o.position.set(home.x + x, home.y + py, home.z + z));

  function update(t, cam) {
    aim(cam, t);
    const apart = smooth((t - L[0].end + 0.5) / 1.5), join = smooth((t - L[5].start + 0.1) / 1.9), e = apart * (1 - join);
    const away = smooth((t - L[0].end + 0.5) / 1.4);
    for (const { o } of pieces.stand) o.visible = away < 1;
    front.position.y = 0;
    pieces.stand.forEach(({ o, home }) => { const g = o.parent.parent === device.group && o.parent !== front ? o.parent : o; g.userData.home ??= g.position.clone(); g.position.y = g.userData.home.y - away * 1.9; });
    move('lip', 0, 0, 0.3 * e); move('monitor', 0, 0, 0.17 * e); move('webcam', 0, 0.1 * e, 0.02 * e); move('bars', 0, 0, -0.1 * e);
    pi.group.position.set(piHome.x, piHome.y, piHome.z - 0.25 * e);
    const out = apart * (1 - smooth((t - surface + 0.1) / 0.1));
    speaker.position.set(0, spkHome.y - 0.02 * out, spkHome.z - 0.15 * out);

    // Cables: screen, camera, speaker
    const P = (v) => v.clone().applyEuler(pi.group.rotation).add(pi.group.position), mon = pieces.monitor[0].o.position;
    const run = (a, b, sag, r, i) => {
      const curve = new THREE.CatmullRomCurve3([a.p, a.p.clone().add(a.d), a.p.clone().add(a.d).lerp(b.p.clone().add(b.d), 0.5).add(sag), b.p.clone().add(b.d), b.p]);
      cables[i].geometry.dispose(); cables[i].geometry = new THREE.TubeGeometry(curve, 56, r, 8); return curve;
    };
    const down = new V(0, -0.022, 0), showCables = out > 0.02;
    cables.forEach((c) => { c.visible = showCables; });
    hdmiPlug.visible = showCables; hdmiPlug.position.set(0.06, y - 0.08, mon.z - 0.0365);
    const hdmi = run({ p: P(pi.ports.hdmi), d: down }, { p: new V(0.06, y - 0.08, mon.z - 0.023), d: new V(0, 0, -0.025 - 0.02 * e) }, new V(0.03, -0.03 * e, 0), 0.0022, 0);
    run({ p: P(pi.ports.usb), d: new V(-0.03, 0, 0) }, { p: pieces.webcam[1].home.clone().add(new V(0, 0.1 * e, 0.02 * e - 0.013)), d: new V(0, 0, -0.04) }, new V(-0.05, 0.02, -0.03), 0.0018, 1);
    run({ p: P(pi.ports.audio), d: down }, { p: speaker.position.clone().add(new V(-0.052, 0, 0)), d: new V(-0.02, 0, 0) }, new V(-0.02, 0, 0), 0.0014, 2);

    // The computer sends the picture to the screen while it is being introduced
    const flow = Math.max(during(3, t), during(4, t));
    pulses.forEach((m, i) => { const u = (t * 0.45 + i / pulses.length) % 1; hdmi.getPointAt(u, m.position); m.visible = flow > 0.02; m.scale.setScalar(Math.max(0.001, flow * (0.7 + 0.5 * Math.sin(u * Math.PI)))); });

    // The AI
    const ai = during(4, t, 0.2), chip = front.localToWorld(P(pi.ports.chip)), orbAt = chip.clone().add(new V(0.0, 0.185, -0.03));
    orb.visible = ai > 0.01; orb.material.uniforms.fade.value = ai; orb.position.copy(orbAt); orb.quaternion.copy(cam.quaternion); orb.scale.setScalar(0.4 + 0.6 * ai);
    const right = new V(1, 0, 0).applyQuaternion(cam.quaternion), upv = new V(0, 1, 0).applyQuaternion(cam.quaternion), near = new V(0, 0, 1).applyQuaternion(cam.quaternion);
    cards.forEach((s, i) => {
      const k = THREE.MathUtils.clamp((t - L[4].start - 0.3 - i * 0.55) / 2.6, 0, 1), arrive = smooth(k / 0.25), into = smooth((k - 0.6) / 0.4);
      const from = orbAt.clone().addScaledVector(right, [-0.25, 0.25, -0.25][i]).addScaledVector(upv, [0.09, 0.03, -0.045][i]).addScaledVector(near, 0.03);
      s.visible = ai > 0.01 && k > 0 && into < 1; s.position.lerpVectors(from, orbAt, into);
      s.scale.set(0.19, 0.0653, 1).multiplyScalar(Math.max(0.001, arrive * (1 - into * 0.85))); s.material.opacity = arrive * (1 - into * into);
    });

    // The voice
    const talk = L[5], voice = smooth((t - talk.start - 2.4) / 0.5) * (1 - smooth((t - talk.end - 0.1) / 0.3));
    waves.forEach((m, i) => { const u = (t * 0.8 + i / waves.length) % 1; m.visible = voice > 0.01; m.position.copy(speaker.position).add(new V(0, 0, -0.018 - u * 0.07)); m.scale.setScalar(0.03 + u * 0.085); m.material.opacity = voice * (1 - u) * 0.75; });
    const beat = voice * Math.sin(t * 60) * 0.0006; cones.forEach((c) => { c.userData.z ??= c.position.z; c.position.z = c.userData.z + beat; });
  }

  // ---- Names, pinned to the parts: anchor in the frame's own space, offset in the 1600 x 900 picture
  const from = (part, i, dx = 0, dy = 0, dz = 0) => () => front.localToWorld(pieces[part][i].o.position.clone().add(new V(dx, dy, dz)));
  const span = (i, a = 0, b = 0) => [L[i].start + a, L[i].end + 0.15 + b];
  const labels = [
    { when: span(0, 0.6, -0.5), at: from('monitor', 0, 0.2, 0.06, 0.03), to: [210, -120], title: 'Monitor', note: '22 inch' },
    { when: span(0, 1.4, -0.5), at: from('box', 1, -0.2, 0, 0.045), to: [-190, 60], title: 'Wooden frame', note: '54 x 33 cm', left: true },
    { when: span(0, 2.4, -0.5), at: from('stand', 1, 0, -0.35, 0.014), to: [210, 20], title: 'Wooden stand', note: '' },
    { when: span(1, 0.3), at: from('monitor', 0, 0.235, 0.09, 0.03), to: [150, -110], title: 'Screen', note: 'time, weather and plans' },
    { when: span(2, 0.1), at: from('webcam', 2, 0.004, 0.004, 0.004), to: [190, -170], title: 'Camera', note: 'sees you' },
    { when: span(2, 0.8), at: from('webcam', 2, -0.0235, 0, 0.002), to: [-170, 150], title: 'Microphone', note: 'hears you', left: true },
    { when: span(3, 0.5), at: () => front.localToWorld(pi.ports.chip.clone().applyEuler(pi.group.rotation).add(pi.group.position)), to: [190, -270], title: 'Raspberry Pi 4', note: 'runs my program' },
    { when: span(4, 0.3), at: () => orb.position.clone().add(new V(0, 0.055, 0)), to: [150, -90], title: 'Claude', note: 'the AI model' },
    { when: [L[5].start + 0.5, L[5].start + 2.3], at: from('box', 0, 0.12, 0.009, 0), to: [-170, -110], title: 'Wooden frame', note: 'holds it together', left: true },
    { when: [L[5].start + 2.7, L[5].end + 0.3], at: () => front.localToWorld(speaker.position.clone().add(new V(-0.03, 0.021, -0.015))), to: [190, -130], title: 'Speaker', note: 'my voice' },
  ];
  return { scene, update, labels, speakLight: device.speakLight, /** For tools/parts-picture.mjs. */ kit: { THREE, rounded, front, device, pieces, pi, piHome, speaker, spkHome, camera, cables, hdmiPlug, floor, pulses, orb, cards, waves } };
}
