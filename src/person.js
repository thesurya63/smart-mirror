// The young man (Microsoft Rocketbox, MIT). Like everything else, his pose depends only on film time.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { STAND } from './mirror.js';
import { rng, smooth } from './util.js';

const DIR = 'models/person/';
const STRIDES = 3;          // full walk cycles before he slows down
const ARRIVE = 0.4;         // he has stopped this long before his first line
const SPOT = new THREE.Vector3(STAND.x - 0.02, 0, STAND.z + 0.62);
const FADE = 0.45;

const VISEMES = ['Sil', 'PP', 'FF', 'TH', 'DD', 'KK', 'CH', 'SS', 'nn', 'RR', 'aa', 'E', 'I', 'O', 'U'];
const LETTERS = { a: 'aa', e: 'E', i: 'I', o: 'O', u: 'U', y: 'I', p: 'PP', b: 'PP', m: 'PP', f: 'FF', v: 'FF', t: 'DD', d: 'DD', l: 'nn', n: 'nn',
  k: 'KK', g: 'KK', c: 'KK', q: 'KK', x: 'KK', h: 'E', j: 'CH', s: 'SS', z: 'SS', r: 'RR', w: 'U' };

export async function createPerson(timeline, mirror, aniso) {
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

  const group = new THREE.Group(), rig = gltf.scene;
  const faces = [];
  let part = 0;                         // the file keeps its three parts in the order of mats, without names
  rig.traverse((o) => {
    if (!o.isMesh) return;
    o.material = mats[part++];
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;            // his bounds move with the skeleton
    o.userData.bake = false;
    if (o.morphTargetDictionary) faces.push(o);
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

  // ---- How much he is talking or listening at time t
  const during = (who, t) => lines.reduce((w, l) => l.speaker !== who ? w :
    Math.max(w, smooth((t - l.start + 0.15) / FADE) * (1 - smooth((t - l.end) / FADE))), 0);

  const r = rng(24), blinks = [];
  for (let b = 1.2; b < timeline.duration; b += 2 + r() * 3.6) blinks.push(b);
  const shape = {};
  const face = (t) => {
    for (const k in shape) shape[k] = 0;
    const add = (k, v) => { shape[k] = Math.max(shape[k] ?? 0, v); };
    const blink = blinks.reduce((m, b) => Math.max(m, 1 - Math.abs(t - b) / 0.09), 0);
    add('BlinkLeft', blink); add('BlinkRight', blink);
    const line = lines.find((l) => l.speaker === 'person' && t >= l.start && t < l.end);
    if (line) {
      // Until the voice is recorded, mouth shapes follow the spelling of the words.
      const chars = line.text.toLowerCase().replace(/[^a-z ]/g, ''), at = (t - line.start) / (line.end - line.start) * chars.length;
      for (let i = Math.floor(at) - 1; i <= at + 1; i++) {
        const v = LETTERS[chars[i]], w = 1 - Math.abs(at - i - 0.5) / 1.4;
        if (v && w > 0) add(v, w * 0.75);
      }
    }
    const warm = 0.12 + 0.16 * during('mirror', t);
    add('SmileLeft', warm); add('SmileRight', warm);
  };
  const slots = faces.map((o) => Object.entries(o.morphTargetDictionary).map(([name, i]) => {
    const v = name.match(/^AA_VI_(\d+)/);
    return [i, v ? VISEMES[+v[1]] : name.replace(/^AK_\d+_(Eye|Mouth)?/, '')];
  }));

  // ---- Touching the screen: the right arm is solved so the fingertip lands on the button
  const bone = (n) => rig.getObjectByName(`Bip01_${n}`), V = THREE.Vector3, Q = THREE.Quaternion;
  const B = { spine: bone('Spine1'), upper: bone('R_UpperArm'), fore: bone('R_Forearm'), hand: bone('R_Hand'),
    index: bone('R_Finger1'), i1: bone('R_Finger11'), i2: bone('R_Finger12'), little: bone('R_Finger4') };
  const curl = ['2', '21', '22', '3', '31', '32', '4', '41', '42'].map((n) => bone(`R_Finger${n}`)), straight = [B.index, B.i1, B.i2];
  const posed = [B.spine, B.upper, B.fore, B.hand, ...curl, ...straight], kept = posed.map((b) => b.quaternion.clone());
  const at = (b) => b.getWorldPosition(new V());
  const turnWorld = (b, q) => { // rotate a joint by a world-space turn
    const parent = b.parent.getWorldQuaternion(new Q()), world = b.getWorldQuaternion(new Q()).premultiply(q);
    b.quaternion.copy(parent.invert().multiply(world)); b.updateMatrixWorld(true);
  };
  const aim = (b, from, to) => turnWorld(b, new Q().setFromUnitVectors(from.clone().normalize(), to.clone().normalize()));
  const { touch } = timeline.cues;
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
    const basis = (d, s) => { const z = d.clone().cross(s).normalize(); return new THREE.Matrix4().makeBasis(d, z.clone().cross(d).normalize(), z); };
    const tipOf = () => { const a = at(B.i1), b = at(B.i2); return b.clone().addScaledVector(b.clone().sub(a).normalize(), TIP); };
    const now = basis(tipOf().sub(at(B.index)).normalize(), at(B.index).sub(at(B.little)).normalize()), want = basis(point, side.clone().add(new V(0, 0.35, 0)).normalize());
    const handWorld = new Q().setFromRotationMatrix(want).multiply(new Q().setFromRotationMatrix(now).invert()).multiply(B.hand.getWorldQuaternion(new Q()));
    const setHand = () => { B.hand.quaternion.copy(B.fore.getWorldQuaternion(new Q()).invert().multiply(handWorld)); B.hand.updateMatrixWorld(true); };
    setHand();
    const wrist = mirror.touch.clone().addScaledVector(mirror.normal, 0.002).sub(tipOf().sub(at(B.hand)));
    // Then shoulder and elbow, by triangle lengths, with the elbow hanging down and out
    const s = at(B.upper), a = s.distanceTo(at(B.fore)), b = at(B.fore).distanceTo(at(B.hand)), line = wrist.clone().sub(s);
    const d = Math.min(line.length(), (a + b) * 0.998); line.normalize();
    const along = (a * a - b * b + d * d) / (2 * d), out = Math.sqrt(Math.max(0, a * a - along * along));
    const pole = new V(0.45, -1, 0); pole.addScaledVector(line, -pole.dot(line)).normalize();
    const elbow = s.clone().addScaledVector(line, along).addScaledVector(pole, out);
    aim(B.upper, at(B.fore).sub(s), elbow.clone().sub(s));
    aim(B.fore, at(B.hand).sub(at(B.fore)), wrist.clone().sub(at(B.fore)));
    setHand();
    if (go >= 1) miss = tipOf().distanceTo(mirror.touch);
    posed.forEach((j, i) => j.quaternion.slerpQuaternions(start[i], j.quaternion.clone(), go));
  }
  const TIP = 0.024, CURL = 1.15, restPose = new Map([...curl, ...straight].map((b) => [b, b.quaternion.clone()]));
  let miss = null;

  function update(t) {
    posed.forEach((b, i) => b.quaternion.copy(kept[i])); // undo last frame's arm so every frame starts clean
    group.visible = t >= enterAt;
    if (!group.visible) return;
    const w = { idle: 0, talk: 0, listen: 0, walk: 0, walkStop: 0 };
    let done = walkDistance;
    if (t < slowAt) {
      const into = t - enterAt, n = Math.floor(into / len('walk')), at = into - n * len('walk');
      acts.walk.time = at; w.walk = 1; done = n * stride + travelled('walk', at);
    } else if (t < stopAt + FADE) {
      const at = Math.min(t - slowAt, len('walkStop') - 1e-4);
      acts.walkStop.time = at; w.walkStop = 1 - smooth((t - stopAt) / FADE); done = STRIDES * stride + travelled('walkStop', at);
    }
    const still = 1 - w.walk - w.walkStop;
    if (still > 0) {
      const talk = during('person', t), listen = during('mirror', t) * (1 - talk);
      w.talk = still * talk; w.listen = still * listen; w.idle = Math.max(0, still - w.talk - w.listen);
      for (const n of ['idle', 'talk', 'listen']) acts[n].time = (t - stopAt + FADE) % len(n);
    }
    for (const n in w) acts[n].setEffectiveWeight(w[n]);
    mixer.update(0);
    posed.forEach((b, i) => kept[i].copy(b.quaternion));

    const u = THREE.MathUtils.clamp((total - walkDistance + done) / total, 0, 1);
    route.getPointAt(u, group.position);
    const dir = route.getTangentAt(u), facing = Math.atan2(dir.x, dir.z);
    const toMirror = Math.atan2(STAND.x - SPOT.x, STAND.z - SPOT.z);
    const turn = Math.atan2(Math.sin(toMirror - facing), Math.cos(toMirror - facing));
    group.rotation.y = facing + turn * smooth((u - 0.8) / 0.2);

    reach(t);

    face(t);
    faces.forEach((o, i) => { for (const [k, name] of slots[i]) o.morphTargetInfluences[k] = shape[name] ?? 0; });
  }
  return { group, update, enterAt, stopAt, miss: () => miss };
}
