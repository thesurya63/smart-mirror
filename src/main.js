import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { N8AOPass } from 'n8ao';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildTimeline } from './timeline.js';
import { updateCamera } from './camera.js';
import { createRoom, SUN } from './room.js';
import { createTyping, createKeyPresses } from './typing.js';
import { createMacScreen } from './mac.js';
import { createScreen } from './screen.js';
import { createInside } from './inside.js';
import { createOverlay } from './overlay.js';
import { createAudio } from './audio.js';
import { createPerson } from './person.js';
import { exportForBake } from './baked.js';

const capture = new URLSearchParams(location.search).has('capture');
document.body.classList.toggle('capture', capture);
const $ = (id) => document.getElementById(id);

const timeline = buildTimeline();
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: capture, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
$('stage').append(renderer.domElement);

const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.05, 1600);
const screen = await createScreen(timeline, renderer.capabilities.getMaxAnisotropy());
const typing = createTyping(timeline);
const mac = createMacScreen(timeline, typing, renderer.capabilities.getMaxAnisotropy());
const { scene: room, baked, updateReflections, mirror, materials } = await createRoom(renderer, screen.texture, mac.texture);
const person = await createPerson(timeline, mirror, typing, renderer.capabilities.getMaxAnisotropy());
room.add(person.group, person.cloth);
const pressKeys = createKeyPresses(room, typing);
const inside = createInside(timeline, screen.texture, materials, room.environment);
const overlay = createOverlay($("stage"), timeline.cues, timeline.duration);
const isInside = (time) => time >= timeline.cues.dive && time < timeline.cues.surface;
if (!baked) console.warn('Baked light is missing or out of date: run npm run bake');

const target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, target);
const ao = new N8AOPass(room, camera, 16, 16); // draws the room and adds soft contact shadows
Object.assign(ao.configuration, { aoRadius: 0.16, distanceFalloff: 0.5, intensity: 1.6, gammaCorrection: false });
ao.configuration.color = new THREE.Color(0x1c0f06);
ao.setQualityMode('Medium');
composer.addPass(ao);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(16, 16), 0.1, 0.5, 1.6));
composer.addPass(new OutputPass());

let t = 0, playing = false, soundClock;
const audio = createAudio(timeline);

function resize() {
  const w = innerWidth, h = innerHeight, a = 16 / 9;
  const cw = Math.min(w, h * a), ch = cw / a;
  const ratio = capture ? 1 : Math.min(devicePixelRatio, 1.5);
  renderer.setPixelRatio(ratio); renderer.setSize(cw, ch);
  composer.setPixelRatio(ratio); composer.setSize(cw, ch);
  camera.aspect = a;
  Object.assign($('overlay').style, { width: `${cw}px`, height: `${ch}px` });
}

function draw() {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  ao.scene = isInside(t) ? inside.scene : room;
  if (!isInside(t)) updateReflections(camera, size.x, size.y);
  composer.render();
}
/** Draws the film at time t. Everything visible is a function of t alone. */
function update(time) {
  const now = timeline.at(time);
  t = now.t;
  person.update(t);
  screen.update(t); mac.update(t); pressKeys(t);
  mirror.speakLight(screen.state); inside.speakLight(screen.state);
  if (isInside(t)) inside.update(t, camera); else updateCamera(camera, timeline, t, mirror);
  camera.updateMatrixWorld();
  if (isInside(t)) inside.scene.updateMatrixWorld();
  draw();
  overlay.update(t, camera, isInside(t) ? inside.labels : []);
  if (!capture) {
    $('seek').value = t;
    $('time').textContent = `${clock(t)} / ${clock(timeline.duration)}`;
  }
}
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

async function setPlaying(on) {
  if (on && t >= timeline.duration) t = 0;
  if (on) { $('start').disabled = true; await audio.load(); soundClock = audio.play(t); } else audio.stop();
  playing = on;
  $('toggle').textContent = on ? 'Pause' : 'Play';
  $('start').hidden = true;
  if (on) requestAnimationFrame(frame);
}
function frame() {
  if (!playing) return;
  update(Math.max(0, soundClock())); // the picture follows the sound
  if (t >= timeline.duration) setPlaying(false); else requestAnimationFrame(frame);
}

resize();
update(0);
addEventListener('resize', () => { resize(); update(t); });

if (!capture) {
  $('seek').max = timeline.duration;
  $('start').textContent = 'Play film'; $('start').disabled = false;
  $('start').onclick = () => setPlaying(true);
  $('toggle').onclick = () => setPlaying(!playing);
  $('seek').oninput = (e) => { update(+e.target.value); if (playing) soundClock = audio.play(t); };
  addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); setPlaying(!playing); } });
}
window.film = { ready: true, inside, renderer, strokes: typing.strokes, camera, cues: timeline.cues, miss: person.miss, dustMiss: person.dustMiss, typingMiss: person.typingMiss, joint: person.joint, face: person.face, pose: person.update, duration: timeline.duration, scenes: timeline.scenes, seek: update,
  /** For checks only: draw the room from any position. */
  view(from, to, fov = 60) {
    camera.position.set(...from); camera.fov = fov; camera.lookAt(...to); camera.updateProjectionMatrix();
    draw();
  },
  exportForBake: () => ({ ...exportForBake(room), sun: SUN }) };
