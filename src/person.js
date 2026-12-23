// The young man (Microsoft Rocketbox, MIT). Like everything else, his pose depends only on film time.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DESK } from './desk.js';
import { STAND } from './mirror.js';
import { smoother } from './smoother.js';
import { KEYBOARD } from './typing.js';
import { addTwist } from './twist.js';
import { createCloth } from './cloth.js';
import { createSpeechFace } from './speech.js';
import { createAttention } from './attention.js';
import { rng, smooth } from './util.js';

const DIR = 'models/person/';
const STRIDES = 3;          // full walk cycles before he slows down
const ARRIVE = 0.4;         // he has stopped this long before his first line
const SPOT = new THREE.Vector3(STAND.x - 0.02, 0, STAND.z + 0.62);
const SHELF = new THREE.Vector3(-0.72, 0, -2.2), SHELF_FACING = Math.PI - 0.3; // turned a little towards the mirror
const SEAT = new THREE.Vector3(DESK.seat[0], 0, DESK.seat[1] - 0.02);
const LOWER = new THREE.Vector3(-0.57, 1.002, -2.642), UPPER = new THREE.Vector3(-0.53, 1.422, -2.67); // the middle of the wiping on each shelf
const EDGE = -2.52;         // front of the shelves
const FADE = 0.7;

export async function createPerson(timeline, mirror, typing, aniso) {
  const tl = new THREE.TextureLoader();
  const tex = async (file, srgb) => {
    const x = await tl.loadAsync(DIR + file);
    x.flipY = false; x.anisotropy = aniso; if (srgb) x.colorSpace = THREE.SRGBColorSpace;
    return x;
  };
  const [gltf, headC, headN, headR, bodyC, bodyN, bodyR, hair] = await Promise.all([
    new GLTFLoader().loadAsync(DIR + 'person.glb'), tex('head_color.jpg', true), tex('head_normal.jpg'), tex('head_rough.jpg'),
    tex('body_color.jpg', true), tex('body_normal.jpg'), tex('body_rough.jpg'), tex('hair.png', true)]);
  const mats = [
    new THREE.MeshStandardMaterial({ color: 0xe6f2ff, map: headC, normalMap: headN, roughnessMap: headR }),
    new THREE.MeshStandardMaterial({ map: bodyC, normalMap: bodyN, roughnessMap: bodyR }),
    // Soft hair edges without sorting problems: multisampled cut-out
    new THREE.MeshStandardMaterial({ map: hair, roughness: 0.6, side: THREE.DoubleSide, alphaTest: 0.35, alphaToCoverage: true }),
  ];

  // Teeth and tongue sit in one corner of the head picture and come out black in the shade of the lips. Lift only them.
  mats[0].onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    float inMouth = step(vMapUv.x, 0.198) * step(0.59, vMapUv.y); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.62 + vec3(0.075, 0.018, 0.015), inMouth);`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n    totalEmissiveRadiance += vec3(0.02, 0.005, 0.004) * inMouth;'); };

  const group = new THREE.Group(), rig = gltf.scene;
  const faces = [], skins = [];
  let part = 0;                         // the file keeps its three parts in the order of mats, without names
  rig.traverse((o) => {
    if (!o.isMesh) return;
    if (part < 2) o.geometry = smoother(o.geometry, part ? 2 : 1);
    o.material = mats[part++];
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;            // his bounds move with the skeleton
    o.userData.bake = false;
    skins.push(o);
    if (o.geometry.morphAttributes.position && o.morphTargetDictionary) faces.push(o);
    else { o.morphTargetInfluences = undefined; o.morphTargetDictionary = undefined; }
  });
  group.add(rig);

  // Clips keep only height changes; travel is taken out here and applied along his path instead.
  const mixer = new THREE.AnimationMixer(rig), acts = {}, travel = {};
  for (const clip of gltf.animations) {
    const pos = clip.tracks.find((k) => k.name.startsWith('Person.position'));
    if (pos) {
      travel[clip.name] = { times: pos.times, z: pos.values.filter((_, i) => i % 3 === 2).map((z) => z - pos.values[2]) };
      for (let i = 0; i < pos.values.length; i += 3) pos.values[i] = pos.values[i + 2] = 0;
    }
    const a = acts[clip.name] = mixer.clipAction(clip);
    a.play(); a.setEffectiveWeight(0);
  }
  const travelled = (name, time) => {
    const { times, z } = travel[name];
    let i = 1; while (i < times.length - 1 && times[i] < time) i++;
    return THREE.MathUtils.lerp(z[i - 1], z[i], THREE.MathUtils.clamp((time - times[i - 1]) / (times[i] - times[i - 1]), 0, 1));
  };
  const len = (n) => acts[n].getClip().duration;
  const stride = travelled('walk', Infinity), stopRun = travelled('walkStop', Infinity);

  // ---- Route: in from the hallway, through the doorway, to the mirror
  const route = new THREE.CatmullRomCurve3([[-0.5, 0, 5.4], [-0.45, 0, 3.6], [0.05, 0, 1.6], [0.72, 0, 0.0], [SPOT.x, 0, SPOT.z]].map((p) => new THREE.Vector3(...p)));
  route.arcLengthDivisions = 400;
  const total = route.getLength(), walkDistance = STRIDES * stride + stopRun;
  const lines = timeline.scenes.flatMap((s) => s.lines), firstLine = lines.find((l) => l.speaker === 'person');
  const stopAt = firstLine.start - ARRIVE, slowAt = stopAt - len('walkStop'), enterAt = slowAt - STRIDES * len('walk');

  // ---- What he does while they talk. Sitting down and standing up fall on camera cuts.
  const L = Object.fromEntries(lines.map((l) => [l.id, l])), { sit, stand } = timeline.cues;
  const facingMirror = Math.atan2(STAND.x - SPOT.x, STAND.z - SPOT.z);
  /** A walk of whole steps between two places. The path bows away from the wall until its length matches the steps. */
  const leg = (at, from, to, turnFrom, turnTo, { begin = true, cycles = 0 } = {}) => {
    const want = (begin ? travelled('walkStart', Infinity) : 0) + cycles * stride + stopRun, mid = from.clone().add(to).multiplyScalar(0.5);
    let lo = 0, hi = 2.5, path;
    for (let i = 0; i < 24; i++) { const b = (lo + hi) / 2; path = new THREE.QuadraticBezierCurve3(from, mid.clone().setZ(mid.z + b), to); path.arcLengthDivisions = 200; if (path.getLength() < want) lo = b; else hi = b; }
    const t1 = begin ? len('walkStart') : 0, t2 = t1 + cycles * len('walk');
    return { at, path, want, turnFrom, turnTo, begin, cycles, t1, t2, stop: at + t2 + len('walkStop') };
  };
  const legs = [
    leg(L['wake-1'].end + 0.1, SPOT, SHELF, facingMirror, SHELF_FACING),
    leg(sit - 2.4, SHELF, new THREE.Vector3(2.6, 0, -0.98), SHELF_FACING, Math.PI, { cycles: 1 }),
    leg(stand, new THREE.Vector3(2.12, 0, -1.2), SPOT, 0, facingMirror, { begin: false }),
  ];
  // At the end he turns away from the mirror and walks out the way he came in
  { const path = new THREE.CatmullRomCurve3([[SPOT.x, 0, SPOT.z], [0.7, 0, -1.6], [0.52, 0, -1.2], [0.5, 0, -0.3], [0.05, 0, 1.6], [-0.45, 0, 3.6], [-0.5, 0, 6.4]].map((p) => new THREE.Vector3(...p))); path.arcLengthDivisions = 400;
    const at = L['goodbye-2'].end + 0.25, t1 = len('walkStart'); legs.push({ at, path, want: path.getLength(), turnFrom: facingMirror, begin: true, cycles: 9, t1, t2: t1 + 9 * len('walk'), stop: Infinity }); }
  const leaving = (t) => smooth((t - legs[3].at + 0.15) / 0.7);     // his eyes and head let go of the mirror as he turns
  const wipeFrom = legs[0].stop - 0.3, wipeTo = legs[1].at - 0.2;
  const nearAngle = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

  /** Where he is at time t, which way his body faces, and which walking or sitting clips carry him. */
  function place(t) {
    if (t >= sit && t < stand) return { position: SEAT.clone(), yaw: Math.PI, clips: [['sitTable', (t - sit) % len('sitTable'), 1]] };
    const now = legs.findLast((l) => t >= l.at), clips = [];
    if (now) {
      const into = t - now.at; let done;
      if (into < now.t1) { clips.push(['walkStart', into, smooth(into / 0.35)]); done = travelled('walkStart', into); }
      else if (into < now.t2) { const at = (into - now.t1) % len('walk'); clips.push(['walk', at, 1]); done = travelled('walkStart', Infinity) + Math.floor((into - now.t1) / len('walk')) * stride + travelled('walk', at); }
      else { const at = Math.min(into - now.t2, len('walkStop') - 1e-4); clips.push(['walkStop', at, 1 - smooth((t - now.stop) / FADE)]); done = now.want - stopRun + travelled('walkStop', at); }
      const u = THREE.MathUtils.clamp(done / now.want, 0, 1), dir = now.path.getTangentAt(u);
      const heading = Math.atan2(dir.x, dir.z); let by = heading - now.turnFrom; by = Math.atan2(Math.sin(by), Math.cos(by)); if (now === legs[3] && by < -1) by += 2 * Math.PI; // half a turn: keep going the same way round
      const along = now.begin ? now.turnFrom + by * smooth(into / 1.5) : heading;
      return { position: now.path.getPointAt(u), yaw: now.turnTo === undefined ? along : nearAngle(along, now.turnTo, smooth((u - 0.6) / 0.4)), clips, leg: now };
    }
    let done = walkDistance;
    if (t < slowAt) {
      const into = Math.max(0, t - enterAt), n = Math.floor(into / len('walk')), at = into - n * len('walk');
      clips.push(['walk', at, 1]); done = n * stride + travelled('walk', at);
    } else if (t < stopAt + FADE) {
      const at = Math.min(t - slowAt, len('walkStop') - 1e-4);
      clips.push(['walkStop', at, 1 - smooth((t - stopAt) / FADE)]); done = STRIDES * stride + travelled('walkStop', at);
    }
    const u = THREE.MathUtils.clamp((total - walkDistance + done) / total, 0, 1), dir = route.getTangentAt(u);
    return { position: route.getPointAt(u), yaw: nearAngle(Math.atan2(dir.x, dir.z), facingMirror, smooth((u - 0.7) / 0.3)), clips };
  }

  // ---- How much he is talking or listening at time t
  const during = (who, t) => lines.reduce((w, l) => l.speaker !== who ? w :
    Math.max(w, smooth((t - l.start + 0.15) / FADE) * (1 - smooth((t - l.end) / FADE))), 0);

  const shape = {}, attention = createAttention(timeline), speechFace = createSpeechFace(timeline, attention, during);
  const slots = faces.map((o) => Object.entries(o.morphTargetDictionary).map(([name, i]) => {
    const v = name.match(/^AA_VI_(\d+)/);
    return [i, v ? speechFace.VISEMES[+v[1]] : name.replace(/^AK_\d+_(Eye|Mouth)?/, '')];
  }));

  // ---- Touching the screen: the right arm is solved so the fingertip lands on the button
  const bone = (n) => rig.getObjectByName(`Bip01_${n}`), V = THREE.Vector3, Q = THREE.Quaternion;
  const B = { spine: bone('Spine1'), upper: bone('R_UpperArm'), fore: bone('R_Forearm'), hand: bone('R_Hand'),
    index: bone('R_Finger1'), i1: bone('R_Finger11'), i2: bone('R_Finger12'), little: bone('R_Finger4') };
  const curl = ['2', '21', '22', '3', '31', '32', '4', '41', '42'].map((n) => bone(`R_Finger${n}`)), straight = [B.index, B.i1, B.i2];
  const arms = Object.fromEntries(['L', 'R'].map((s) => { const b = (n) => bone(`${s}_${n}`); return [s, { upper: b('UpperArm'), fore: b('Forearm'), hand: b('Hand'), index: b('Finger1'), little: b('Finger4'),
    knuckles: ['1', '2', '3', '4'].map((n) => b(`Finger${n}`)), rest: ['1', '11', '12', '2', '21', '22', '3', '31', '32', '4', '41', '42', '0', '01', '02'].map((n) => b(`Finger${n}`)) }]; }));
  const neck = bone('Neck'), head = bone('Head');
  const eyes = [bone('LEye'), bone('REye')];
  const posed = [...new Set([...eyes, bone('Spine'), B.spine, bone('Spine2'), neck, head, ...Object.values(arms).flatMap((a) => [a.upper, a.fore, a.hand, ...a.rest])])], kept = posed.map((b) => b.quaternion.clone());
  const at = (b) => b.getWorldPosition(new V());
  const turnWorld = (b, q) => { // rotate a joint by a world-space turn
    const parent = b.parent.getWorldQuaternion(new Q()), world = b.getWorldQuaternion(new Q()).premultiply(q);
    b.quaternion.copy(parent.invert().multiply(world)); b.updateMatrixWorld(true);
  };
  const aim = (b, from, to) => turnWorld(b, new Q().setFromUnitVectors(from.clone().normalize(), to.clone().normalize()));
  const { touch } = timeline.cues;
  const basis = (d, s) => { const z = d.clone().cross(s).normalize(); return new THREE.Matrix4().makeBasis(d, z.clone().cross(d).normalize(), z); };
  /** Shoulder and elbow by triangle lengths, elbow towards `pole`. */
  function bend(a, wrist, pole) {
    const s = at(a.upper), u = s.distanceTo(at(a.fore)), f = at(a.fore).distanceTo(at(a.hand)), line = wrist.clone().sub(s);
    const d = Math.min(line.length(), (u + f) * 0.998); line.normalize();
    const along = (u * u - f * f + d * d) / (2 * d), out = Math.sqrt(Math.max(0, u * u - along * along));
    const p = pole.clone(); p.addScaledVector(line, -p.dot(line)).normalize();
    const elbow = s.clone().addScaledVector(line, along).addScaledVector(p, out);
    // The elbow is a hinge: turn the upper arm until its hinge lies across the bend, then only fold the forearm
    const du = elbow.clone().sub(s).normalize(), df = wrist.clone().sub(elbow).normalize(), across = du.clone().cross(df).normalize();
    const world = new Q().setFromRotationMatrix(basis(du, across)).multiply(new Q().setFromRotationMatrix(basis(new V(1, 0, 0), a.hinge)).invert());
    a.upper.quaternion.copy(a.upper.parent.getWorldQuaternion(new Q()).invert().multiply(world));
    a.fore.quaternion.setFromAxisAngle(a.hinge, du.angleTo(df)); a.upper.updateMatrixWorld(true);
  }
  /** Rests a flat hand at a place: fingers along `dir`, index finger on the `thumb` side. */
  function lay(a, wrist, dir, thumb, pole, k, fingers, turn = 1) {
    if (k <= 0) return;
    const before = a.hand.getWorldQuaternion(new Q());
    const joints = [a.upper, a.fore, a.hand, ...a.rest], start = joints.map((b) => b.quaternion.clone());
    for (const b of a.rest) b.quaternion.copy(openHand.get(b));
    fingers(a); a.hand.updateMatrixWorld(true);
    const now = basis(at(a.knuckles[1]).sub(at(a.hand)).normalize(), at(a.index).sub(at(a.little)).normalize());
    const world = new Q().setFromRotationMatrix(basis(dir.clone().normalize(), thumb)).multiply(new Q().setFromRotationMatrix(now).invert()).multiply(a.hand.getWorldQuaternion(new Q()));
    if (turn < 1) world.copy(before.slerp(world, turn));
    bend(a, wrist, pole);
    a.hand.quaternion.copy(a.fore.getWorldQuaternion(new Q()).invert().multiply(world));
    joints.forEach((j, i) => j.quaternion.slerpQuaternions(start[i], j.quaternion.clone(), k));
    a.upper.updateMatrixWorld(true);
  }
  const openHand = new Map(Object.values(arms).flatMap((a) => a.rest).map((b) => [b, b.quaternion.clone()]));
  const Z = new V(0, 0, 1), fold = (b, angle) => b.quaternion.multiply(new Q().setFromAxisAngle(Z, angle));

  acts.idle.setEffectiveWeight(1); mixer.update(0);
  for (const a of Object.values(arms)) { const q = a.fore.quaternion, s = q.w < 0 ? -1 : 1; a.hinge = new V(0, q.y * s, q.z * s).normalize(); }
  acts.idle.setEffectiveWeight(0);
  const twist = addTwist(skins, Object.values(arms));

  // ---- Dusting the shelf with a cloth
  const LIFT = 1.7, liftAt = L['briefing-2'].start + 0.5, grabAt = wipeFrom + 1.15, leaveAt = wipeTo - 1.3; // he takes the cloth up to the next shelf on camera
  const rag = createCloth({ centre: LOWER.clone().add(new V(0.01, 0, 0.035)), edge: EDGE, walls: [-1.15, -0.312] }), cloth = rag.mesh;
  const wiping = (t) => smooth((t - wipeFrom) / 1.1) * (1 - smooth((t - wipeTo + 1.35) / 1.65));
  const lifted = (t) => smooth((t - liftAt) / LIFT);
  const stroke = (t) => smooth((t - grabAt) / 0.7) * (1 - smooth((t - liftAt + 0.7) / 0.7) * (1 - smooth((t - liftAt - LIFT) / 0.7))) * (1 - smooth((t - leaveAt + 0.8) / 0.7)) * (1 - 0.45 * during('person', t));
  /** The middle of the hand at time t: long strokes across, creeping from the back to the front and round again. */
  const wipeAt = (t) => {
    const on = stroke(t), a = (t - grabAt) * 3.5 + 0.35 * Math.sin((t - grabAt) * 0.8), up = lifted(t), to = LOWER.clone().lerp(UPPER, up);
    const wide = 0.125 - 0.02 * up, deep = 0.05 - 0.02 * up;
    return to.add(new V(wide * on * Math.sin(a), 0, on * (deep * Math.sin(a * 0.29 + 0.6) + 0.02 * Math.cos(a))));
  };
  const PALM = 0.105;                                // from the wrist to the middle of the hand
  function dust(t) {
    const k = wiping(t); if (k <= 0) return;
    const a = arms.R, up = lifted(t), air = Math.sin(Math.PI * up), low = up < 0.5 ? LOWER : UPPER, mid = wipeAt(t), side = mid.x - low.x;
    // Flat on the cloth the hand swings with the forearm; on the way up the fingers point up and forward
    const dir = new V(-0.26 - 1.1 * side * (1 - air), -0.13, -1).normalize().lerp(new V(-0.25, 0.75, -0.6).normalize(), smooth(air * 1.15)).normalize();
    const thumb = new V(-1, 0.1 * (1 - air), -0.1);
    const flat = (at, d) => at.clone().addScaledVector(d.clone().setY(0), -PALM).add(new V(0, 0.037, 0));
    let end = flat(mid, dir);
    if (up > 0 && up < 1) { // out over the edge, up in front of the shelves, and in again
      const p0 = flat(LOWER, dir), p3 = flat(UPPER, dir), q = 1 - up;
      end = p0.multiplyScalar(q ** 3).addScaledVector(new V(-0.42, 1.14, -2.3), 3 * q * q * up).addScaledVector(new V(-0.42, 1.68, -2.3), 3 * q * up * up).addScaledVector(p3, up ** 3);
    }
    // The hand travels over the shelf edge, not through it
    const from = at(a.hand), over = low.y + 0.2, via = new V((from.x + end.x) / 2 + 0.04, over, -2.42);
    const wrist = from.multiplyScalar((1 - k) ** 2).addScaledVector(via, 2 * k * (1 - k)).addScaledVector(end, k * k);
    lay(a, wrist, dir, thumb, new V(0.8, -1 + 0.5 * up, 0.35), smooth(k / 0.75), (h) => h.knuckles.forEach((b, i) => { fold(b, 0.1 + 0.32 * air); fold(h.rest[i * 3 + 1], 0.55 * air); fold(h.rest[i * 3 + 2], 0.35 * air); }), k);
    // Every fingertip and the thumb rest on the cloth
    const down = smooth((k - 0.75) / 0.25) * (1 - smooth(air / 0.35)); if (down <= 0) return;
    group.updateMatrixWorld(true);
    const start = a.rest.map((b) => b.quaternion.clone()), tips = [0, 1, 2, 3, 4].map((i) => { const b = i === 4 ? a.rest.slice(12) : a.rest.slice(i * 3, i * 3 + 3), s = b[0].getWorldScale(new V()).x, w = b[2].localToWorld(new V(REACH / s, 0, 0)); w.addScaledVector(dir, i === 4 ? 0.004 : 0.012); return [b, w.setY(low.y + 0.0035 + PAD)]; });
    a.rest.forEach((b) => b.quaternion.copy(openHand.get(b))); a.hand.updateMatrixWorld(true);
    dustMiss = tips.map(([b, w]) => press(b, w, 0.25));
    a.rest.forEach((b, i) => b.quaternion.slerpQuaternions(start[i], b.quaternion.clone(), down)); a.hand.updateMatrixWorld(true);
  }
  let dustMiss = [];
  /** The hand as the cloth feels it: a rod for each finger joint and for the palm, and the bones that carry it. */
  function handShape() {
    group.updateMatrixWorld(true);
    const a = arms.R, bones = [a.hand, ...a.rest], rods = [], n = (b) => bones.indexOf(b), rod = (p, q, r, b) => rods.push([...p.toArray(), ...q.toArray(), r, b]);
    for (const i of [0, 3, 6, 9, 12]) { const f = a.rest.slice(i, i + 3), s = f[0].getWorldScale(new V()).x, tip = f[2].localToWorld(new V(REACH / s, 0, 0)); rod(at(f[0]), at(f[1]), 0.0085, n(f[0])); rod(at(f[1]), at(f[2]), 0.008, n(f[1])); rod(at(f[2]), tip, 0.007, n(f[2])); }
    for (const b of a.knuckles) rod(at(a.hand).lerp(at(b), 0.35), at(b), 0.012, 0);
    return { rods, bones: bones.map((b) => b.matrixWorld.clone()) };
  }
  /** Leaning into the work: the back bends forward and follows the strokes. */
  const spine = [bone('Spine'), bone('Spine1'), bone('Spine2')];
  function lean(pitch, yaw) {
    const g = group.rotation.y;
    for (const b of spine) { turnWorld(b, new Q().setFromAxisAngle(new V(Math.cos(g), 0, -Math.sin(g)), pitch / 3)); turnWorld(b, new Q().setFromAxisAngle(new V(0, 1, 0), yaw / 3)); }
  }

  // ---- Typing: every finger reaches for its own key, following the words in typing.js
  const board = new THREE.Matrix4().compose(new V(DESK.keys[0], DESK.top + 0.008, DESK.keys[2]), new Q().setFromAxisAngle(new V(1, 0, 0), 0.035), new V(1, 1, 1));
  const PAD = 0.0075, REACH = 0.021;   // half a fingertip's thickness, and last joint to the middle of the pad
  /** Bends a finger's two outer joints until it is the right length, then points it at the key. */
  function press([base, middle, end], target, straighten = 0) {
    const scale = base.getWorldScale(new V()).x, l1 = middle.position.x * scale, l2 = end.position.x * scale, from = at(base), want = from.distanceTo(target);
    const r1 = 2 * Math.atan2(openHand.get(middle).z, openHand.get(middle).w), r2 = 2 * Math.atan2(openHand.get(end).z, openHand.get(end).w);
    const size = (m) => { const a = r1 + m, b = a + r2 + 0.55 * m; return Math.hypot(l1 + l2 * Math.cos(a) + REACH * Math.cos(b), l2 * Math.sin(a) + REACH * Math.sin(b)); };
    let lo = -straighten, hi = 1.7; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (size(m) > want) lo = m; else hi = m; }
    fold(middle, lo); fold(end, 0.55 * lo); base.updateMatrixWorld(true);
    const tip = end.localToWorld(new V(REACH / scale, 0, 0));
    aim(base, tip.sub(from), target.clone().sub(from));
    return end.localToWorld(new V(REACH / scale, 0, 0)).distanceTo(target);
  }
  const STRETCH = [0.6, 0.45, 0.5, 0.9];   // how much the hand helps each finger, index to little
  let typingMiss = {};
  function type(t) {
    typingMiss = {};
    for (const [n, s] of [['L', -1], ['R', 1]]) {
      const a = arms[n], spots = [0, 1, 2, 3, 4].map((i) => typing.finger(n, i, t)), rest = typing.finger(n, 1, -1);
      // The hand drifts a little towards whichever finger is stretching, and dips with each press
      const drift = [0, 1, 2, 3].reduce((d, i) => { const h = typing.finger(n, i, -1); return [d[0] + (spots[i].x - h.x) * STRETCH[i], d[1] + (spots[i].z - h.z) * STRETCH[i], d[2] + Math.min(0, spots[i].y) * 0.8]; }, [0, 0, 0]);
      spots[4].x += drift[0]; spots[4].z += drift[1] * 0.6; // the thumb goes along with the hand
      const wrist = new V(rest.x + s * 0.027 + drift[0], 0.047 + 0.0015 * Math.sin(t * 1.9 + s) + drift[2], rest.z + (s < 0 ? 0.137 : 0.132) + drift[1]).applyMatrix4(board);
      lay(a, wrist, new V(-s * 0.16, 0.03, -1), new V(-s, 0.16, 0), new V(s * 0.75, -1, 0.35), 1, (h) => h.knuckles.forEach((b) => fold(b, 0.45)));
      spots.forEach((p, i) => { typingMiss[n + i] = (press(i === 4 ? a.rest.slice(12) : a.rest.slice(i * 3, i * 3 + 3), new V(p.x, KEYBOARD.top + PAD + p.y, p.z).applyMatrix4(board))); });
    }
  }

  // ---- Where he looks: head and neck share the turn, within what is comfortable
  const macScreen = new V(...DESK.screen), keysAt = new V(...DESK.keys);
  const face0 = new V(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new Q()).invert());
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  /** Turns the head to a direction in the room (yaw, pitch), keeping a little of the clip's own movement. */
  function lookAlong([yawTo, pitchTo], k) {
    group.updateMatrixWorld(true);
    const f = face0.clone().applyQuaternion(head.getWorldQuaternion(new Q())), now = Math.atan2(f.x, f.z);
    const yaw = wrap(yawTo - now) * k, pitch = (pitchTo - Math.asin(f.y)) * k;
    for (const [b, share] of [[neck, 0.3], [head, 0.7]]) { // the shoulders hang from the neck, so arms are placed after this
      turnWorld(b, new Q().setFromAxisAngle(new V(0, 1, 0), yaw * share));
      const g = now + yaw; turnWorld(b, new Q().setFromAxisAngle(new V(-Math.cos(g), 0, Math.sin(g)), pitch * share));
    }
  }
  /** What he would look at if nobody spoke: the way he walks, the cloth, or the Mac and its keys. */
  function task(t) {
    const p = place(t);
    if (t >= sit && t < stand) return macScreen.clone().lerp(keysAt, 0.3 * smooth(Math.sin(t * 0.7) * 2.2 - 0.9));
    const ahead = place(t + 0.35), away = new V(Math.sin(ahead.yaw), 0, Math.cos(ahead.yaw)).multiplyScalar(3).add(p.position).setY(1.25);
    if (p.leg === legs[0] || p.leg === legs[1]) { const near = wipeAt(t), k = smooth((t - legs[0].stop + 1.3) / 1.1) * (1 - smooth((t - wipeTo + 0.3) / 1)); return away.lerp(near, k); }
    if (p.leg === legs[3]) return away;
    return away.lerp(mirror.centre, p.leg === legs[2] ? smooth((t - stand) / 1) : smooth((t - slowAt + 0.4) / 1.2));
  }
  // His head follows one smooth line through the whole film. It is worked out once, then blurred over time, so it can never snap.
  const STEP = 1 / 30, track = [];
  for (let i = 0; i * STEP <= timeline.duration; i++) {
    const t = i * STEP, p = place(t), seated = t >= sit && t < stand, lean = wiping(t), g = p.yaw;
    const eye = p.position.clone().add(new V(Math.sin(g), 0, Math.cos(g)).multiplyScalar(seated ? 0.1 : 0.06 + 0.2 * lean)).setY(seated ? 1.24 : 1.66 - 0.05 * lean);
    const way = (q) => { const d = q.clone().sub(eye).normalize(); return [wrap(Math.atan2(d.x, d.z) - g), Math.asin(d.y)]; };
    const a = way(task(t)), b = way(mirror.centre), k = attention.head(t) * (1 - leaving(t));
    const yaw = 1.4 * Math.tanh((a[0] + (b[0] - a[0]) * k) / 1.4);          // eases into the end of a comfortable turn
    track.push([yaw, THREE.MathUtils.clamp(a[1] + (b[1] - a[1]) * k, -0.55, 0.3)]);
  }
  const soft = track.map((_, i) => { // blurred, but never across the two camera cuts where he changes place
    const t = i * STEP, part = (x) => (x >= sit) + (x >= stand), sum = [0, 0]; let n = 0;
    for (let j = Math.max(0, i - 15); j <= Math.min(track.length - 1, i + 15); j++) { if (part(j * STEP) !== part(t)) continue; const w = Math.exp(-(((j - i) * STEP) ** 2) / (2 * 0.15 ** 2)); n += w; sum[0] += w * track[j][0]; sum[1] += w * track[j][1]; }
    return [sum[0] / n, sum[1] / n];
  });
  function headAt(t) {
    const x = Math.max(0, t / STEP), i = Math.min(Math.floor(x), soft.length - 2), part = (y) => (y >= sit) + (y >= stand);
    const near = [i, i + 1].filter((n) => part(n * STEP) === part(t)).map((n) => soft[n]), [a, b = a] = near;
    return [a[0] + (b[0] - a[0]) * (x - i), a[1] + (b[1] - a[1]) * (x - i)];
  }
  // Eyes finish the turn the head leaves over, and make the small quick jumps real eyes make
  const eyeForward = eyes.map((e) => new V(0, 0, 1).applyQuaternion(e.getWorldQuaternion(new Q()).invert())), jumps = [];
  { const q = rng(91); for (let a = 0; a < timeline.duration; a += 0.5 + q() * 1.7) jumps.push([a, (q() - 0.5) * 0.11, (q() - 0.5) * 0.06]); }
  function gaze(target, t) {
    group.updateMatrixWorld(true);
    const i = jumps.findLastIndex((x) => t >= x[0]), b = jumps[Math.max(i, 0)], a = jumps[Math.max(i - 1, 0)], k = smooth((t - b[0]) / 0.06);
    const f = face0.clone().applyQuaternion(head.getWorldQuaternion(new Q())).normalize();
    eyes.forEach((e, n) => {
      const d = target.clone().sub(at(e)).normalize(); d.x += a[1] + (b[1] - a[1]) * k; d.y += a[2] + (b[2] - a[2]) * k; d.normalize();
      const off = f.angleTo(d); const most = 0.4 * Math.tanh(off / 0.4); if (off > 1e-4) d.copy(f.clone().lerp(d, most / off).normalize());
      const parent = e.parent.getWorldQuaternion(new Q()).invert(), world = e.getWorldQuaternion(new Q());
      world.premultiply(new Q().setFromUnitVectors(eyeForward[n].clone().applyQuaternion(world), d));
      e.quaternion.copy(parent.multiply(world));
    });
  }
  function reach(t) {
    const go = smooth((t - touch + 1.25) / 1.25) * (1 - smooth((t - touch - 2.6) / 1));
    if (go <= 0) return;
    const start = posed.map((b) => b.quaternion.clone());
    group.updateMatrixWorld(true);
    const into = mirror.normal.clone().negate(), side = new V(-1, 0, 0);
    turnWorld(B.spine, new Q().setFromAxisAngle(new V(1, 0, 0), -0.1));
    for (const b of straight) b.quaternion.copy(restPose.get(b)); 
    for (const b of curl) b.quaternion.copy(restPose.get(b)).multiply(new Q().setFromAxisAngle(new V(0, 0, 1), CURL));
    B.hand.updateMatrixWorld(true);
    // Hand first: finger pointing at the glass and slightly down, thumb side to the left
    const point = into.clone().add(new V(0, -0.12, 0)).normalize();
    const tipOf = () => { const a = at(B.i1), b = at(B.i2); return b.clone().addScaledVector(b.clone().sub(a).normalize(), TIP); };
    const now = basis(tipOf().sub(at(B.index)).normalize(), at(B.index).sub(at(B.little)).normalize()), want = basis(point, side.clone().add(new V(0, 0.35, 0)).normalize());
    const handWorld = new Q().setFromRotationMatrix(want).multiply(new Q().setFromRotationMatrix(now).invert()).multiply(B.hand.getWorldQuaternion(new Q()));
    const setHand = () => { B.hand.quaternion.copy(B.fore.getWorldQuaternion(new Q()).invert().multiply(handWorld)); B.hand.updateMatrixWorld(true); };
    setHand();
    const wrist = mirror.touch.clone().addScaledVector(mirror.normal, 0.002).sub(tipOf().sub(at(B.hand)));
    // Then shoulder and elbow, by triangle lengths, with the elbow hanging down and out
    bend(arms.R, wrist, new V(0.45, -1, 0));
    setHand();
    if (go >= 1) miss = tipOf().distanceTo(mirror.touch);
    posed.forEach((j, i) => j.quaternion.slerpQuaternions(start[i], j.quaternion.clone(), go));
  }
  const TIP = 0.024, CURL = 1.15, restPose = new Map([...curl, ...straight].map((b) => [b, b.quaternion.clone()]));
  let miss = null;

  function update(t) {
    posed.forEach((b, i) => b.quaternion.copy(kept[i])); // undo last frame's arm so every frame starts clean
    rag.update(t); // it already lies on the shelf before he comes in
    group.visible = t >= enterAt;
    if (!group.visible) return;
    const w = { idle: 0, talk: 0, listen: 0, walk: 0, walkStart: 0, walkStop: 0, sitTable: 0 };
    const seated = t >= sit && t < stand, spot = place(t), now = spot.leg;
    group.position.copy(spot.position); group.rotation.y = spot.yaw;
    for (const [n, time, weight] of spot.clips) { acts[n].time = time; w[n] = weight; }
    const still = 1 - w.walk - w.walkStart - w.walkStop - w.sitTable, busy = wiping(t), talk = during('person', t), listen = during('mirror', t) * (1 - talk);
    if (still > 0) {
      w.talk = still * talk * (1 - busy); w.listen = still * listen * (1 - busy); w.idle = Math.max(0, still - w.talk - w.listen);
      for (const n of ['idle', 'talk', 'listen']) acts[n].time = (t - stopAt + FADE) % len(n);
    }
    for (const n in w) acts[n].setEffectiveWeight(w[n]);
    mixer.update(0);
    posed.forEach((b, i) => kept[i].copy(b.quaternion));
    group.updateMatrixWorld(true);

    const [turn, tilt] = headAt(t), sway = Math.sin(t * 0.9) * 0.012 + Math.sin(t * 0.53 + 2) * 0.014, nod = speechFace.nod(t);
    const hang = arms.L.upper.getWorldQuaternion(new Q());
    // The back joins in the turn, as it does when a real person looks round
    lean((0.33 - 0.24 * lifted(t)) * busy, (seated ? 0.05 : 0.34) * turn + busy * (0.2 - 0.9 * (wipeAt(t).x - LOWER.x)));
    lookAlong([group.rotation.y + turn + sway, tilt + nod], 0.88);
    if (seated) type(t);
    else if (busy > 0) { // the free arm keeps hanging down while the back leans
      const p = arms.L.upper.parent.getWorldQuaternion(new Q()).invert();
      arms.L.upper.quaternion.slerp(p.multiply(hang), 0.8 * busy); arms.L.upper.updateMatrixWorld(true);
      dust(t);
    }

    gaze(task(t).lerp(mirror.centre, attention.eyes(t) * (1 - leaving(t))), t);
    reach(t);
    twist();

    speechFace.update(t, shape);
    faces.forEach((o, i) => { for (const [k, name] of slots[i]) o.morphTargetInfluences[k] = shape[name] ?? 0; });
  }
  /** For checks: where a joint is now, in metres. */
  const joint = (n) => bone(n).getWorldPosition(new V()).toArray();
  rag.simulate(wipeFrom + 0.4, leaveAt + 1.6, grabAt, leaveAt, (t) => { update(t); return { ...handShape(), level: (lifted(t) < 0.5 ? LOWER : UPPER).y }; });
  
  /** For checks: set face shapes by name and read them all. */
  const face = (set = {}) => { faces.forEach((o, i) => { for (const [k, name] of slots[i]) if (name in set) o.morphTargetInfluences[k] = set[name]; }); return faces.map((o, i) => Object.fromEntries(slots[i].map(([k, n]) => [n, +o.morphTargetInfluences[k].toFixed(2)]))); };
  return { group, cloth, joint, face, dustMiss: () => dustMiss, update, enterAt, stopAt, miss: () => miss, typingMiss: () => typingMiss };
}
