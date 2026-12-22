import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { createMirror } from './mirror.js';
import { createCity } from './city.js';
import { createReflection } from './reflection.js';
import { applyBake, bakeTargets, patchMaterial } from './baked.js';
import { createDesk } from './desk.js';
import { block, cushion, curtain, metres, rounded, tulips } from './shapes.js';
import { rng } from './util.js';

// A modern apartment on the 15th floor. Metres. Glass wall on the left, mirror on the back wall, doorway in front.
const R = { x: 3.6, zBack: -3.1, zFront: 3.4, h: 2.85 };
const WIN = { z0: -2.5, z1: 2.8, y1: 2.62 };
const DOOR = { x0: -0.95, x1: 0.05, h: 2.2 };
export const SUN = { position: [-9, 4.4, 3.4], target: [0, 0.6, 0], color: 0xffcf9c, strength: 8 };

export async function createRoom(renderer, picture, macPicture) {
  const scene = new THREE.Scene();
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const tl = new THREE.TextureLoader(), gltf = new GLTFLoader();

  const surface = async (name, extra = {}, tinted = false) => {
    const [map, normalMap, roughnessMap] = await Promise.all(['diff', 'nor_gl', 'rough'].map((k) => tl.loadAsync(`textures/${name}_${k}.jpg`)));
    map.colorSpace = THREE.SRGBColorSpace;
    for (const x of [map, normalMap, roughnessMap]) { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = aniso; }
    return new THREE.MeshStandardMaterial({ map: tinted ? null : map, normalMap, roughnessMap, ...extra });
  };
  const model = async (name) => {
    const { scene: s } = await gltf.loadAsync(`models/${name}/${name}.gltf`);
    s.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    return s;
  };

  const names = ['modern_coffee_table_01', 'modern_wooden_cabinet', 'modern_arm_chair_01', 'potted_plant_02', 'potted_plant_04', 'pachira_aquatica_01',
    'fern_02', 'ceramic_vase_01', 'ceramic_vase_02', 'modern_ceiling_lamp_01', 'brass_vase_03', 'wicker_basket_01', 'dining_chair_02', 'desk_lamp_arm_01'];
  const [tile, sofaMat, rugMat, wall, walnut, oak, sky, ...rest] = await Promise.all([
    surface('tile'),
    surface('caban', { color: 0xc9c1b5, normalScale: new THREE.Vector2(1.6, 1.6) }, true),
    surface('curly_teddy_natural', { color: 0xcfc6b8, normalScale: new THREE.Vector2(1.5, 1.5) }, true),
    surface('white_plaster_02', { color: 0xf0ebe2, normalScale: new THREE.Vector2(0.16, 0.16), roughness: 1 }, true),
    surface('walnut_veneer', { color: 0xb9b2aa }),
    surface('oak_veneer_01', { color: 0xf0dcc0 }),
    new HDRLoader().loadAsync('hdri/sky.hdr'),
    ...['glass', 'stone', 'white'].map((n) => tl.loadAsync(`textures/facade_${n}.jpg`)),
    ...names.map(model),
  ]);
  const facades = rest.slice(0, 3);
  const m = Object.fromEntries(names.map((n, i) => [n, rest[i + 3]]));

  sky.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.background = sky;
  scene.backgroundIntensity = 2.6;
  scene.backgroundRotation.y = 1.2;
  scene.fog = new THREE.Fog(0xe6e1da, 10, 620);
  const city = createCity(facades, pmrem.fromEquirectangular(sky).texture);
  scene.add(city);

  // ---- Plain materials
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const white = std({ color: 0xf6f3ee, roughness: 0.6 });
  const black = std({ color: 0x1b1a19, metalness: 0.5, roughness: 0.42 });
  const brass = std({ color: 0xb08d57, metalness: 1, roughness: 0.3 });
  const greige = std({ color: 0xa79d90, roughness: 0.55 });
  const glow = (intensity, color = 0xffc98f) => std({ color: 0x000000, emissive: color, emissiveIntensity: intensity });
  const strip = glow(14);

  const add = (geo, mat, x, y, z, parent = scene) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const place = (obj, x, y, z, ry = 0, s = 1) => { obj.position.set(x, y, z); obj.rotation.y = ry; obj.scale.setScalar(s); scene.add(obj); return obj; };
  const box = (x0, x1, y0, y1, z0, z1, mat, { tile: t = 2, step = 0.1, swap = false, parent = scene } = {}) =>
    add(metres(block(x1 - x0, y1 - y0, z1 - z0, step), t, swap), mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, parent);
  const shell = (w, h, mat, x, y, z, rx, ry, t = 2) => { // one inner surface of the room
    const g = new THREE.PlaneGeometry(w, h, Math.ceil(w / 0.05), Math.ceil(h / 0.05));
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + x + z) / t, (p.getY(i) - (rx ? z : 0)) / t);
    const s = add(g, mat, x, y, z);
    s.rotation.set(rx, ry, 0); s.userData.shell = true;
    return s;
  };

  // ---- Shell
  const W = 2 * R.x, D = R.zFront - R.zBack, zc = (R.zFront + R.zBack) / 2;
  const floor = shell(W, D + 2.2, tile, 0, 0, zc + 1.1, -Math.PI / 2, 0, 3.2);
  shell(W, D + 2.2, white, 0, R.h, zc + 1.1, Math.PI / 2, 0);
  shell(W, R.h, wall, 0, R.h / 2, R.zBack, 0, 0);
  shell(D + 2.2, R.h, wall, R.x, R.h / 2, zc + 1.1, 0, -Math.PI / 2);
  shell(R.x + DOOR.x0, R.h, wall, (DOOR.x0 - R.x) / 2, R.h / 2, R.zFront, 0, Math.PI);
  shell(R.x - DOOR.x1, R.h, wall, (DOOR.x1 + R.x) / 2, R.h / 2, R.zFront, 0, Math.PI);
  shell(DOOR.x1 - DOOR.x0, R.h - DOOR.h, wall, (DOOR.x0 + DOOR.x1) / 2, (R.h + DOOR.h) / 2, R.zFront, 0, Math.PI);
  shell(W, R.h, wall, 0, R.h / 2, 5.6, 0, Math.PI);
  shell(WIN.z0 - R.zBack, R.h, wall, -R.x, R.h / 2, (WIN.z0 + R.zBack) / 2, 0, Math.PI / 2);
  shell(R.zFront - WIN.z1, R.h, wall, -R.x, R.h / 2, (R.zFront + WIN.z1) / 2, 0, Math.PI / 2);
  shell(WIN.z1 - WIN.z0, R.h - WIN.y1, wall, -R.x, (R.h + WIN.y1) / 2, (WIN.z0 + WIN.z1) / 2, 0, Math.PI / 2);
  // Solid outside, which only blocks light
  const solid = std({ color: 0x9a948b });
  const outer = (...a) => { const o = box(...a, solid, { step: 9 }); o.userData.bake = false; o.userData.blocksLight = true; };
  const e = 0.004;
  outer(-R.x - 0.4, R.x + 0.4, -0.3, -e, R.zBack - 0.4, 6);
  outer(-R.x - 0.4, R.x + 0.4, R.h + e, R.h + 0.3, R.zBack - 0.4, 6);
  outer(-R.x - 0.4, R.x + 0.4, -0.3, R.h + 0.3, R.zBack - 0.4, R.zBack - e);
  outer(R.x + e, R.x + 0.4, -0.3, R.h + 0.3, R.zBack, 6);
  outer(-R.x, R.x, 0, R.h, 5.6 + e, 6);
  outer(-R.x - 0.25, -R.x - e, 0, R.h, R.zBack, WIN.z0);
  outer(-R.x - 0.25, -R.x - e, 0, R.h, WIN.z1, 6);
  outer(-R.x - 0.25, -R.x - e, WIN.y1, R.h, WIN.z0, WIN.z1);
  outer(-R.x, DOOR.x0 - e, 0, R.h, R.zFront + e, R.zFront + 0.12);
  outer(DOOR.x1 + e, R.x, 0, R.h, R.zFront + e, R.zFront + 0.12);
  // Slim door lining
  for (const x of [DOOR.x0, DOOR.x1]) box(x - 0.02, x + 0.02, 0, DOOR.h, R.zFront - 0.01, R.zFront + 0.13, black);
  box(DOOR.x0 - 0.02, DOOR.x1 + 0.02, DOOR.h, DOOR.h + 0.04, R.zFront - 0.01, R.zFront + 0.13, black);

  // ---- Lowered ceiling panel with a hidden strip of light all round, and recessed spots
  const C = { x0: -2.7, x1: 2.9, z0: -2.0, z1: 2.6, y: 2.73 };
  box(C.x0, C.x1, C.y, C.y + 0.05, C.z0, C.z1, white, { step: 0.07 });
  box(C.x0 + 0.1, C.x1 - 0.1, C.y + 0.05, R.h, C.z0 + 0.1, C.z1 - 0.1, white, { step: 0.3 });
  const cove = (x0, x1, z0, z1) => { box(x0, x1, C.y + 0.052, C.y + 0.066, z0, z1, strip, { step: 0.5 }).castShadow = false; };
  cove(C.x0 + 0.06, C.x1 - 0.06, C.z0 + 0.06, C.z0 + 0.08); cove(C.x0 + 0.06, C.x1 - 0.06, C.z1 - 0.08, C.z1 - 0.06);
  cove(C.x0 + 0.06, C.x0 + 0.08, C.z0 + 0.06, C.z1 - 0.06); cove(C.x1 - 0.08, C.x1 - 0.06, C.z0 + 0.06, C.z1 - 0.06);
  const spot = glow(18, 0xffd9ae);
  for (const [x, z] of [[-1.7, -1.55], [-0.4, -1.55], [0.95, -1.55], [2.3, -1.55], [-1.7, 2.15], [2.3, 2.15]]) {
    add(new THREE.CylinderGeometry(0.036, 0.036, 0.006, 24), spot, x, C.y - 0.001, z).castShadow = false;
    const ring = add(new THREE.TorusGeometry(0.042, 0.006, 10, 40), black, x, C.y - 0.002, z); ring.rotation.x = Math.PI / 2;
  }

  // Hallway light, so the doorway is not a black hole
  add(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 40), glow(7, 0xffdcb4), 0.5, R.h - 0.03, 4.5).castShadow = false;

  // ---- Glass wall: slim black frames, floor to ceiling, and a glass balustrade outside
  const wx = -R.x - 0.1, fr = 0.028;
  const mull = (y0, y1, z0, z1) => box(wx - 0.045, wx + 0.045, y0, y1, z0, z1, black, { step: 0.25 });
  mull(0, 0.05, WIN.z0, WIN.z1); mull(WIN.y1 - 0.05, WIN.y1, WIN.z0, WIN.z1);
  for (let i = 0; i <= 4; i++) { const z = WIN.z0 + fr + (i / 4) * (WIN.z1 - WIN.z0 - 2 * fr); mull(0.05, WIN.y1 - 0.05, z - fr, z + fr); }
  box(-R.x - 0.25, -R.x, -0.02, 0.004, WIN.z0, WIN.z1, black, { step: 0.25 });
  box(-R.x - 0.34, -R.x - 0.31, 1.07, 1.095, WIN.z0, WIN.z1, black, { step: 0.25 });
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(WIN.z1 - WIN.z0, WIN.y1),
    new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.02, transparent: true, opacity: 0.05, envMapIntensity: 1 }));
  pane.rotation.y = Math.PI / 2; pane.position.set(wx, WIN.y1 / 2, (WIN.z0 + WIN.z1) / 2);
  pane.userData.bake = false;
  scene.add(pane);
  const sheer = std({ color: 0xf6f1e8, emissive: 0xfff0dc, emissiveIntensity: 0.42, roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: 0.8 });
  for (const [z, w, s] of [[WIN.z0 + 0.12, 0.62, 5], [WIN.z1 - 0.1, 0.72, 9]]) {
    const c = add(curtain(w, 2.66, s), sheer, -R.x + 0.13, 1.35, z);
    c.rotation.y = Math.PI / 2; c.userData.bake = false;
  }
  box(-R.x + 0.1, -R.x + 0.16, 2.69, 2.71, WIN.z0 - 0.3, WIN.z1 + 0.3, black, { step: 0.3 });

  // ---- Wardrobe: full height, walnut doors, and an open lit section beside the mirror
  const wz0 = R.zBack, wz1 = R.zBack + 0.6, top = 2.7, w0 = -3.28, w1 = -0.28, open0 = -1.18;
  box(w0, w1, 0, 0.08, wz0, wz1 - 0.05, black);                                  // plinth
  box(w0, w1, top - 0.02, top, wz0, wz1, walnut, { tile: 1.1 });                 // top
  box(w0, w1, top, R.h, wz0, wz1 - 0.03, white);                                 // filler to the ceiling
  for (const x of [w0, open0 - 0.02, w1 - 0.02]) box(x, x + 0.02, 0.08, top - 0.02, wz0, wz1, walnut, { tile: 1.1, step: 0.06 });
  box(w0 + 0.02, open0 - 0.02, 0.08, top - 0.02, wz1 - 0.06, wz1 - 0.05, black, { step: 0.3 }); // dark gaps between doors
  const dw = (open0 - 0.02 - (w0 + 0.02)) / 4;
  for (let i = 0; i < 4; i++) {
    const x0 = w0 + 0.02 + i * dw + 0.002;
    const g = metres(rounded(dw - 0.004, top - 0.106, 0.024, 0.003, { step: 0.06 }), 1.1);
    const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) + i * 0.41);
    add(g, walnut, x0 + dw / 2 - 0.002, 0.08 + (top - 0.1) / 2, wz1 - 0.012);
    const hx = x0 + (i % 2 ? 0.045 : dw - 0.05);
    add(rounded(0.012, 0.62, 0.014, 0.004, { step: 0.1 }), black, hx, 1.12, wz1 + 0.026);
    for (const y of [0.86, 1.38]) add(new THREE.CylinderGeometry(0.004, 0.004, 0.022, 10), black, hx, y, wz1 + 0.012).rotation.x = Math.PI / 2;
  }
  box(open0, w1 - 0.02, 0.08, top - 0.02, wz0 + 0.002, wz0 + 0.014, walnut, { tile: 1.1, step: 0.05 });
  const shelves = [0.08, 0.52, 0.98, 1.4, 1.82, 2.26];
  for (const y of shelves) {
    box(open0, w1 - 0.02, y, y + 0.022, wz0 + 0.014, wz1 - 0.02, walnut, { tile: 1.1, step: 0.05, swap: true });
    if (y > 0.1) box(open0 + 0.03, w1 - 0.05, y - 0.006, y - 0.001, wz0 + 0.03, wz0 + 0.042, strip, { step: 0.4 }).castShadow = false;
  }
  box(open0 + 0.03, w1 - 0.05, top - 0.027, top - 0.021, wz0 + 0.03, wz0 + 0.042, strip, { step: 0.4 }).castShadow = false;

  // Things on the shelves
  const sx = (k) => open0 + 0.02 + k * (w1 - open0 - 0.06), sz = wz0 + 0.3, on = (i) => shelves[i] + 0.022;
  const r = rng(11);
  const cloth = [0xd9d2c6, 0x6d7479, 0xb7a58f, 0x3e4347, 0xefe9df, 0x8b6f5a].map((c) => { const q = sofaMat.clone(); q.color.set(c); return q; });
  const folded = (x, y, z, n, first) => { for (let i = 0, h = y; i < n; i++) {
    const t = 0.035 + r() * 0.012;
    const g = metres(rounded(0.27 + r() * 0.015, t, 0.33 + r() * 0.015, t * 0.46, { step: 0.03, puff: 0.004 }), 0.4);
    add(g, cloth[(first + i) % 6], x + (r() - 0.5) * 0.008, h + t / 2, z).rotation.y = (r() - 0.5) * 0.05; h += t; } };
  folded(sx(0.24), on(1), sz + 0.04, 5, 0); folded(sx(0.72), on(1), sz + 0.04, 4, 3);
  folded(sx(0.76), on(5), sz + 0.04, 3, 1); // the right of shelf 2 stays clear for dusting
  place(m.wicker_basket_01, sx(0.28), on(0), sz + 0.02, 0, 1); place(m.wicker_basket_01.clone(), sx(0.76), on(0), sz + 0.02, 0, 1);
  place(m.ceramic_vase_02, sx(0.24), on(2), sz, 0, 0.92);
  place(m.brass_vase_03, sx(0.72), on(4), sz, 0, 1.15);
  place(m.potted_plant_04, sx(0.24), on(4), sz + 0.05, 0.4, 0.95);
  const covers = [0x31444d, 0xcdbfa8, 0x8c4a36, 0x59634f, 0xb99a5f, 0x26272a, 0xe2dccf];
  const paper = std({ color: 0xe9e1cf, roughness: 0.95 }), coverMat = covers.map((c) => std({ color: c, roughness: 0.62 }));
  const book = (parent, w, h, d, c) => { // lying flat, spine at -x
    const g = new THREE.Group(); parent.add(g);
    add(rounded(w, 0.0025, d, 0.001, { step: 0.05 }), coverMat[c], 0, h - 0.00125, 0, g); add(rounded(w, 0.0025, d, 0.001, { step: 0.05 }), coverMat[c], 0, 0.00125, 0, g);
    add(rounded(0.003, h, d, 0.0012, { step: 0.05 }), coverMat[c], -w / 2, h / 2, 0, g); add(block(w - 0.008, h - 0.005, d - 0.008, 0.05), paper, 0, h / 2, 0, g);
    return g;
  };
  let bx = sx(0.02);
  for (let i = 0; i < 11; i++) { // a standing row, the last one leaning
    const t = 0.018 + r() * 0.022, h = 0.2 + r() * 0.08, g = book(scene, h, t, 0.15 + r() * 0.03, Math.floor(r() * 7));
    g.rotation.set(-Math.PI / 2, 0, Math.PI / 2, 'ZXY'); g.position.set(bx + t, on(3) + h / 2 + 0.002, sz + 0.04);
    g.rotation.set(0, Math.PI / 2, 0); g.rotation.order = 'ZYX'; g.rotation.set(Math.PI / 2, Math.PI / 2, 0);
    g.setRotationFromMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), i === 10 ? 0.2 : 0),
      new THREE.Vector3(-1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), i === 10 ? 0.2 : 0), new THREE.Vector3(0, 0, -1)));
    bx += t + 0.0015 + (i === 9 ? 0.02 : 0);
  }
  for (let i = 0, y = on(5); i < 3; i++) { const h = 0.026 + r() * 0.012, g = book(scene, 0.21, h, 0.27, (i * 3 + 1) % 7); g.position.set(sx(0.3), y, sz + 0.03); g.rotation.y = Math.PI / 2 + r() * 0.2; y += h; }

  // ---- Rug and sofa
  add(metres(rounded(2.6, 0.022, 3.1, 0.009, { step: 0.05 }), 0.7), rugMat, 1.75, 0.011, 0.6);
  const sofa = new THREE.Group();
  const soft = (w, h, d, rad, x, y, z, puff = 0) => add(metres(rounded(w, h, d, rad, { step: 0.04, puff }), 0.45), sofaMat, x, y, z, sofa);
  soft(2.5, 0.2, 0.95, 0.03, 0, 0.21, 0); soft(2.5, 0.5, 0.16, 0.05, 0, 0.46, -0.4, 0.008);
  for (const s of [-1, 1]) {
    soft(0.17, 0.42, 0.95, 0.05, s * 1.165, 0.37, 0, 0.008);
    soft(1.07, 0.17, 0.76, 0.05, s * 0.538, 0.39, 0.09, 0.022);
    soft(1.05, 0.42, 0.19, 0.075, s * 0.53, 0.66, -0.225, 0.045).rotation.x = -0.17;
    for (const z of [-0.36, 0.36]) add(block(0.03, 0.115, 0.03, 0.05), black, s * 1.1, 0.057, z, sofa);
  }
  const tint = (c) => { const q = sofaMat.clone(); q.color.set(c); return q; };
  const scatter = (size, c, x, y, z, rot, s) => add(cushion(size, 0.08, s), tint(c), x, y, z, sofa).rotation.set(...rot);
  scatter(0.48, 0x9a5a3c, -0.86, 0.68, 0.03, [-0.34, 0.34, 0.09], 1); scatter(0.42, 0xd8cfc0, -0.56, 0.64, 0.12, [-0.4, 0.12, -0.12], 2);
  scatter(0.48, 0x4a5453, 0.84, 0.68, 0.03, [-0.34, -0.3, -0.08], 3);
  place(sofa, 3.05, 0, 0.6, -Math.PI / 2);

  // ---- Table, chair, cabinet
  const tTop = 0.412;
  place(m.modern_coffee_table_01, 1.7, 0.022, 0.55);
  place(m.modern_arm_chair_01, -1.75, 0, -0.75, 0.95);
  place(m.modern_wooden_cabinet, 1.9, 0, R.zFront - 0.29, Math.PI);
  place(m.ceramic_vase_01, 1.7, tTop, 0.38, 0, 0.72);
  const flowers = add(tulips(), std({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), 1.7, tTop + 0.27, 0.38);
  flowers.name = 'tulips';
  const b1 = book(scene, 0.2, 0.026, 0.27, 6), b2 = book(scene, 0.165, 0.02, 0.23, 2);
  b1.position.set(1.68, tTop, 0.86); b1.rotation.y = 0.22; b2.position.set(1.69, tTop + 0.026, 0.86); b2.rotation.y = 0.02;

  // ---- Plants. Each library tree is a trunk plus its own set of leaves.
  const pot = (x, z, rad, h, mat) => {
    const pr = [[0, 0], [rad * 0.72, 0], [rad * 0.8, 0.012], [rad * 0.94, h * 0.6], [rad, h - 0.006], [rad - 0.006, h], [rad - 0.02, h - 0.004], [rad - 0.024, h - 0.05], [0, h - 0.05]];
    add(new THREE.LatheGeometry(pr.map(([a, b]) => new THREE.Vector2(a, b)), 64), mat, x, 0, z);
    const soil = add(new THREE.CylinderGeometry(rad - 0.024, rad - 0.024, 0.01, 40, 1), std({ color: 0x2c2018, roughness: 1 }), x, h - 0.045, z);
    return soil;
  };
  const tree = new THREE.Group();
  m.pachira_aquatica_01.children.filter((c) => /_d$/.test(c.name)).forEach((c) => { c.position.set(0, 0.0, 0); tree.add(c); });
  const potStone = std({ color: 0xcfc8bc, roughness: 0.85 }), potDark = std({ color: 0x35363a, roughness: 0.7 });
  pot(3.27, -2.02, 0.23, 0.4, potStone); place(tree, 3.27, 0.36, -2.02, 2.2, 1.0);
  const fern = new THREE.Group();
  m.fern_02.children.filter((c) => /_b$/.test(c.name)).forEach((c) => { c.position.set(0, 0, 0); fern.add(c); });
  pot(-2.85, 2.35, 0.21, 0.44, potDark); place(fern, -2.85, 0.41, 2.35, 0.5, 1.05);
  place(m.potted_plant_02, 3.05, 0, -0.98, 2.4, 0.86);
  for (const o of [tree, fern, m.potted_plant_02]) o.traverse((q) => { if (q.isMesh && /leaves|fern/.test(q.material.name)) { q.material.side = THREE.DoubleSide; q.material.roughness = 0.5; q.material.color.setRGB(1.7, 1.75, 1.45); } });

  // ---- Picture above the cabinet
  const art = new THREE.CanvasTexture(paintArt()); art.colorSpace = THREE.SRGBColorSpace; art.anisotropy = aniso;
  add(rounded(1.24, 0.86, 0.03, 0.004, { step: 0.1 }), black, 1.9, 1.55, R.zFront - 0.016);
  add(new THREE.PlaneGeometry(1.21, 0.83, 12, 8), std({ map: art, roughness: 0.9 }), 1.9, 1.55, R.zFront - 0.033).rotation.y = Math.PI;

  // ---- Lamps: three glass pendants over the table, and an arc lamp behind the sofa
  const opal = glow(1.5, 0xffd9b0); opal.color.set(0xffffff); opal.roughness = 0.15;
  [[1.5, 0.2, 0.2], [1.95, 0.6, 0.34], [1.55, 1.02, 0.1]].forEach(([x, z, dropBy], i) => {
    const g = i ? m.modern_ceiling_lamp_01.clone() : m.modern_ceiling_lamp_01;
    const s = 0.5, ceilingY = C.y;
    g.traverse((o) => { if (o.isMesh && /glass|globe/.test(o.material.name) && o.material !== opal) { o.material = opal; o.castShadow = false; } });
    // The model hangs to 0.22 below its own zero at 1.17; an extra cord makes up the length
    place(g, x, ceilingY - dropBy - 1.1726 * s, z, i, s);
    add(new THREE.CylinderGeometry(0.0025, 0.0025, dropBy, 8, 6), black, x, ceilingY - dropBy / 2, z);
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.018, 32), black, x, ceilingY - 0.009, z);
  });
  const arc = new THREE.CatmullRomCurve3([[3.32, 0.04, 2.35], [3.33, 1.0, 2.35], [3.28, 1.7, 2.3], [3.0, 2.04, 2.13], [2.6, 2.05, 1.9], [2.42, 1.93, 1.8]].map((a) => new THREE.Vector3(...a)));
  add(new THREE.TubeGeometry(arc, 90, 0.011, 12), brass, 0, 0, 0);
  add(new THREE.CylinderGeometry(0.16, 0.16, 0.045, 64), std({ color: 0x2a2a2c, roughness: 0.35 }), 3.32, 0.0225, 2.35);
  const dome = new THREE.SphereGeometry(0.17, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  add(dome, std({ color: 0xb08d57, metalness: 1, roughness: 0.32, side: THREE.DoubleSide }), 2.42, 1.76, 1.8);
  add(new THREE.SphereGeometry(0.055, 24, 16), glow(9, 0xffcf98), 2.42, 1.8, 1.8).castShadow = false;

  scene.add(createDesk({ walnut, black, brass, std }, macPicture, { chair: m.dining_chair_02, lamp: m.desk_lamp_arm_01, plant: m.potted_plant_04.clone() }));
  const parts = { wood: oak, black, brass, dark: walnut, lens: std({ color: 0x06080c, roughness: 0.08 }) };
  const mirror = createMirror(parts, picture);
  scene.add(mirror.group);

  // ---- The sun is the only live light
  const sun = new THREE.DirectionalLight(SUN.color, SUN.strength);
  sun.position.set(...SUN.position); sun.target.position.set(...SUN.target);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 22 });
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.012; sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  // ---- Stored light, and reflections of the room itself
  const floorReflection = createReflection(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), { mipmaps: true });
  patchMaterial(tile, { reflective: true });
  tile.userData.reflection.uRefl.value = floorReflection.target.texture;
  tile.userData.reflection.uReflMatrix.value = floorReflection.matrix;
  bakeTargets(scene).forEach((o) => patchMaterial(o.material));
  const baked = await applyBake(scene);

  const cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
  const probe = new THREE.CubeCamera(0.05, 1500, cube);
  probe.position.set(0.5, 1.45, 0.1);
  scene.add(probe); mirror.glass.visible = false;
  probe.update(renderer, scene);
  scene.environment = pmrem.fromCubemap(cube.texture).texture;
  scene.remove(probe); mirror.glass.visible = true;

  /** Call before drawing: refreshes what the floor and the mirror reflect. */
  const updateReflections = (camera, w, h) => {
    const on = tile.userData.reflection.uReflOn;
    on.value = 0;
    mirror.glass.visible = false;
    if (camera.position.clone().sub(mirror.centre).dot(mirror.normal) > 0) mirror.reflection.render(renderer, scene, camera, w, h);
    floor.visible = false;
    floorReflection.render(renderer, scene, camera, Math.ceil(w / 2), Math.ceil(h / 2));
    floor.visible = true; mirror.glass.visible = true;
    on.value = 1;
  };
  return { scene, baked, updateReflections, mirror, materials: parts };
}

/** A calm abstract print. */
function paintArt() {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 824;
  const x = c.getContext('2d'), r = rng(8);
  x.fillStyle = '#e9e2d5'; x.fillRect(0, 0, 1200, 824);
  const shape = (col, cx, cy, rx, ry, rot) => { x.fillStyle = col; x.beginPath(); x.ellipse(cx, cy, rx, ry, rot, 0, 7); x.fill(); };
  shape('#b9a78f', 430, 470, 250, 190, 0.3); shape('#2f3a3d', 760, 360, 170, 230, -0.2); shape('#a65f41', 640, 600, 210, 90, 0.1);
  x.strokeStyle = '#1f2122'; x.lineWidth = 5; x.beginPath(); x.moveTo(180, 690); x.bezierCurveTo(420, 120, 720, 820, 1040, 170); x.stroke();
  for (let i = 0; i < 26000; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '255,250,240' : '40,30,20'},0.045)`; x.fillRect(r() * 1200, r() * 824, 2, 2); }
  return c;
}
