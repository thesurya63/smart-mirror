import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { createMirror } from './mirror.js';
import { metreUV, rng } from './util.js';

// Metres. The window is on the left wall, the mirror on the back wall, the doorway on the front wall.
const R = { x: 3.6, zBack: -3.1, zFront: 3.3, h: 2.75 };
const WIN = { z0: -1.5, z1: 1.5, y0: 0.45, y1: 2.35 };
const DOOR = { x0: -0.95, x1: 0.05, h: 2.1 };

export async function createRoom(renderer) {
  const scene = new THREE.Scene();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const tl = new THREE.TextureLoader();
  const gltf = new GLTFLoader();
  const hdr = new HDRLoader();

  // tinted: keep only the surface relief and take the colour from `extra`
  const surface = async (name, extra = {}, tinted = false) => {
    const [map, normalMap, roughnessMap] = await Promise.all(
      ['diff', 'nor_gl', 'rough'].map((k) => tl.loadAsync(`textures/${name}_${k}.jpg`)),
    );
    map.colorSpace = THREE.SRGBColorSpace;
    for (const x of [map, normalMap, roughnessMap]) {
      x.wrapS = x.wrapT = THREE.RepeatWrapping;
      x.anisotropy = maxAniso;
    }
    return new THREE.MeshStandardMaterial({ map: tinted ? null : map, normalMap, roughnessMap, ...extra });
  };
  const model = async (name) => {
    const { scene: s } = await gltf.loadAsync(`models/${name}/${name}.gltf`);
    s.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    return s;
  };

  const names = ['modern_coffee_table_01', 'modern_wooden_cabinet', 'modern_arm_chair_01', 'potted_plant_02',
    'potted_plant_04', 'pachira_aquatica_01', 'side_table_01', 'ceramic_vase_01', 'ceramic_vase_02'];
  const [floorMat, linen, rugMat, wallMat, oak, envMap, outside, ...models] = await Promise.all([
    surface('laminate_floor_02', { color: 0xffe9d0 }),
    surface('rough_linen', { color: 0xddd0bb }, true),
    surface('curly_teddy_natural', { color: 0xe6dccb }, true),
    surface('white_plaster_02', { color: 0xe9dcc8, normalScale: new THREE.Vector2(0.22, 0.22) }, true),
    surface('oak_veneer_01', { color: 0xffe3b8 }),
    hdr.loadAsync('hdri/lebombo.hdr'),
    hdr.loadAsync('hdri/sky.hdr'),
    ...names.map(model),
  ]);
  const m = Object.fromEntries(names.map((n, i) => [n, models[i]]));

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(envMap).texture;
  scene.environmentIntensity = 0.6;
  outside.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = outside;
  scene.backgroundBlurriness = 0.06;
  scene.backgroundIntensity = 2.2;
  scene.backgroundRotation.y = 1.2;

  const add = (geo, mat, x, y, z, parent = scene) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const place = (obj, x, y, z, ry = 0, s = 1) => {
    obj.position.set(x, y, z); obj.rotation.y = ry; obj.scale.setScalar(s); scene.add(obj);
    return obj;
  };

  // ---- Shell. Thick walls, so no sunlight leaks round the edges.
  const paint = new THREE.MeshStandardMaterial({ color: 0xf7f3ec, roughness: 0.55 });
  const box = (x0, x1, y0, y1, z0, z1, mat, tile = 2.2) =>
    add(metreUV(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), tile), mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const T = 0.2;
  const floorGeo = new THREE.BoxGeometry(2 * R.x + 2 * T, 0.1, 9);
  add(metreUV(floorGeo, 2.0), floorMat, 0, -0.05, 1);
  box(-R.x - 1, R.x + 1, R.h, R.h + T, R.zBack - 1, 6, paint); // overhangs, so no light leaks at the edges
  box(-R.x - T, R.x + T, 0, R.h, R.zBack - T, R.zBack, wallMat);
  box(R.x, R.x + T, 0, R.h, R.zBack, 5.5, wallMat);
  box(-R.x - T, -R.x, 0, R.h, R.zBack, WIN.z0, wallMat);
  box(-R.x - T, -R.x, 0, R.h, WIN.z1, 5.5, wallMat);
  box(-R.x - T, -R.x, 0, WIN.y0, WIN.z0, WIN.z1, wallMat);
  box(-R.x - T, -R.x, WIN.y1, R.h, WIN.z0, WIN.z1, wallMat);
  box(-R.x, DOOR.x0, 0, R.h, R.zFront, R.zFront + 0.14, wallMat);
  box(DOOR.x1, R.x, 0, R.h, R.zFront, R.zFront + 0.14, wallMat);
  box(DOOR.x0, DOOR.x1, DOOR.h, R.h, R.zFront, R.zFront + 0.14, wallMat);
  box(-R.x, R.x, 0, R.h, 5.4, 5.5, wallMat); // hallway end wall
  // Door trim and skirting boards
  for (const x of [DOOR.x0, DOOR.x1]) box(x - 0.04, x + 0.04, 0, DOOR.h + 0.04, R.zFront - 0.02, R.zFront + 0.16, paint);
  box(DOOR.x0 - 0.04, DOOR.x1 + 0.04, DOOR.h, DOOR.h + 0.08, R.zFront - 0.02, R.zFront + 0.16, paint);
  box(-R.x, R.x, 0, 0.09, R.zBack, R.zBack + 0.015, paint);
  box(R.x - 0.015, R.x, 0, 0.09, R.zBack, R.zFront, paint);
  box(-R.x, -R.x + 0.015, 0, 0.09, R.zBack, R.zFront, paint);

  // Slim ceiling trim
  const top = R.h - 0.05;
  box(-R.x, R.x, top, R.h, R.zBack, R.zBack + 0.03, paint);
  box(-R.x, R.x, top, R.h, R.zFront - 0.03, R.zFront, paint);
  box(R.x - 0.03, R.x, top, R.h, R.zBack, R.zFront, paint);
  box(-R.x, -R.x + 0.03, top, R.h, R.zBack, R.zFront, paint);

  // ---- Window: frame, bars, sill, sheer curtains
  const wx = -R.x - 0.1;
  const bar = (y0, y1, z0, z1, d = 0.06) => box(wx - d / 2, wx + d / 2, y0, y1, z0, z1, paint);
  bar(WIN.y0, WIN.y0 + 0.06, WIN.z0, WIN.z1); bar(WIN.y1 - 0.06, WIN.y1, WIN.z0, WIN.z1);
  for (const z of [WIN.z0, WIN.z0 + 0.98, WIN.z1 - 1.04, WIN.z1 - 0.06]) bar(WIN.y0, WIN.y1, z, z + 0.06);
  bar(1.72, 1.755, WIN.z0, WIN.z1, 0.04);
  box(-R.x - 0.06, -R.x + 0.09, WIN.y0 - 0.04, WIN.y0, WIN.z0 - 0.06, WIN.z1 + 0.06, paint);
  const sheer = new THREE.MeshStandardMaterial({ color: 0xfffaf2, emissive: 0xffe9cc, emissiveIntensity: 0.16,
    roughness: 0.9, side: THREE.DoubleSide, transparent: true, opacity: 0.86 });
  for (const [z, width] of [[WIN.z0 - 0.02, 0.62], [WIN.z1 + 0.02, 0.62]]) {
    const geo = new THREE.PlaneGeometry(width, 2.42, 90, 12);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / width, hang = 0.5 - p.getY(i) / 2.42;
      p.setZ(i, Math.sin(u * 44 + z) * (0.022 + hang * 0.02) + Math.sin(u * 17) * 0.012);
    }
    geo.computeVertexNormals();
    const c = add(geo, sheer, -R.x + 0.14, 1.25, z);
    c.rotation.y = Math.PI / 2;
  }
  const metal = new THREE.MeshStandardMaterial({ color: 0x2b2622, metalness: 0.7, roughness: 0.4 });
  const rod = add(new THREE.CylinderGeometry(0.012, 0.012, 3.9, 12), metal, -R.x + 0.14, 2.47, 0);
  rod.rotation.x = Math.PI / 2;

  // ---- Rug
  add(metreUV(new RoundedBoxGeometry(2.5, 0.025, 2.9, 3, 0.012), 0.8), rugMat, 1.75, 0.0125, 0.6);

  // ---- Sofa, against the right wall, facing the window
  const sofa = new THREE.Group();
  const soft = (w, h, d, r, x, y, z, mat = linen, puff = 0.02) => {
    const geo = new RoundedBoxGeometry(w, h, d, 10, r);
    const p = geo.attributes.position, n = geo.attributes.normal;
    for (let i = 0; i < p.count; i++) { // swell outwards most at the middle of each face, like a filled cushion
      const [a, b, c] = [p.getX(i) / (w / 2), p.getY(i) / (h / 2), p.getZ(i) / (d / 2)];
      const [nx, ny, nz] = [n.getX(i), n.getY(i), n.getZ(i)];
      const f = (q) => Math.max(0, 1 - q * q);
      const k = puff * (nx * nx * f(b) * f(c) + ny * ny * f(a) * f(c) + nz * nz * f(a) * f(b));
      p.setXYZ(i, p.getX(i) + nx * k, p.getY(i) + ny * k, p.getZ(i) + nz * k);
    }
    const g = metreUV(geo, 0.55);
    const mesh = add(g, mat, x, y, z, sofa);
    return mesh;
  };
  soft(2.2, 0.2, 0.9, 0.05, 0, 0.24, 0, linen, 0);
  soft(2.2, 0.56, 0.2, 0.09, 0, 0.5, -0.36, linen, 0.01);
  for (const s of [-1, 1]) {
    soft(0.2, 0.46, 0.9, 0.09, s * 1.02, 0.39, 0, linen, 0.01);
    soft(0.92, 0.17, 0.7, 0.07, s * 0.46, 0.41, 0.09, linen, 0.03);
    soft(0.9, 0.44, 0.19, 0.09, s * 0.46, 0.68, -0.19, linen, 0.05).rotation.x = -0.16;
    for (const z of [-0.36, 0.36]) add(new THREE.CylinderGeometry(0.022, 0.014, 0.15, 16), oak, s * 0.98, 0.075, z, sofa);
  }
  const terracotta = linen.clone(); terracotta.color.set(0xb8562f);
  const sage = linen.clone(); sage.color.set(0x7f8f66);
  // Scatter cushion: two bulging sheets joined at a pinched seam
  const scatter = (size, mat, x, y, z, rot) => {
    const geo = new THREE.SphereGeometry(1, 64, 48);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [a, b, c] = [p.getX(i), p.getY(i), p.getZ(i)];
      const l = Math.hypot(a, b) || 1, rad = Math.min(1, Math.acos(Math.min(1, Math.abs(c))) / (Math.PI / 2));
      const [ca, sa] = [a / l, b / l];
      const k = rad / Math.pow(Math.pow(Math.abs(ca), 7) + Math.pow(Math.abs(sa), 7), 1 / 7); // disc to rounded square
      const [u, v] = [ca * k, sa * k];
      p.setXYZ(i, (u * size / 2) * (1 - 0.05 * (1 - v * v)), (v * size / 2) * (1 - 0.05 * (1 - u * u)),
        Math.sign(c) * 0.085 * Math.pow(Math.max(0, 1 - rad ** 2.6), 0.62));
    }
    geo.computeVertexNormals();
    const uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.55, p.getY(i) / 0.55);
    add(geo, mat, x, y, z, sofa).rotation.set(...rot);
  };
  scatter(0.46, terracotta, -0.7, 0.7, 0.03, [-0.32, 0.3, 0.1]);
  scatter(0.44, sage, 0.7, 0.69, 0.03, [-0.32, -0.25, -0.12]);
  place(sofa, 3.08, 0, 0.6, -Math.PI / 2);

  // ---- Library furniture
  place(m.modern_coffee_table_01, 1.75, 0.025, 0.55);
  place(m.modern_wooden_cabinet, -1.35, 0, R.zBack + 0.29);
  place(m.modern_arm_chair_01, -2.1, 0, 1.75, 2.0);
  place(m.side_table_01, 3.2, 0, -0.95, -Math.PI / 2, 0.85);
  place(m.potted_plant_02, -3.05, 0, -2.45, 0.5, 0.95);
  place(m.potted_plant_04, 3.2, 0.468, -0.95, 0.4, 0.8);
  place(m.ceramic_vase_02, -2.2, 0.68, R.zBack + 0.27);

  // Money tree: the library file holds several sizes, so take the tallest and stand it in a pot.
  const trees = [];
  m.pachira_aquatica_01.updateMatrixWorld(true);
  m.pachira_aquatica_01.children.forEach((c) => trees.push([c, new THREE.Box3().setFromObject(c)]));
  trees.sort((a, b) => b[1].max.y - a[1].max.y);
  const [tree, tb] = trees[0];
  const mid = tb.getCenter(new THREE.Vector3());
  tree.position.sub(new THREE.Vector3(mid.x, tb.min.y, mid.z));
  const treeGroup = new THREE.Group();
  treeGroup.add(tree);
  place(treeGroup, 2.75, 0.32, -2.45, 0.8, 0.78);
  const potMat = new THREE.MeshStandardMaterial({ color: 0xe9e1d4, roughness: 0.75 });
  const pot = [[0, 0], [0.15, 0], [0.19, 0.03], [0.225, 0.36], [0.205, 0.36], [0.19, 0.31], [0, 0.31]].map(([x, y]) => new THREE.Vector2(x, y));
  add(new THREE.LatheGeometry(pot, 48), potMat, 2.75, 0, -2.45);
  add(new THREE.CylinderGeometry(0.192, 0.192, 0.01, 32), new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 1 }), 2.75, 0.32, -2.45);

  // ---- Flowers in the vase on the coffee table
  const vaseTop = 0.415;
  place(m.ceramic_vase_01, 1.75, vaseTop, 0.35, 0, 0.72);
  scene.add(tulips(1.75, vaseTop + 0.27, 0.35));

  // ---- Books
  const r = rng(7);
  const covers = [0x31505e, 0xd9cdb8, 0xa9523a, 0x6f7d5e, 0xe5b45c, 0x2f2f33];
  const book = (w, h, d, x, y, z, ry, color) => {
    const g = new THREE.Group();
    const cover = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
    const pages = new THREE.MeshStandardMaterial({ color: 0xf2ead9, roughness: 0.9 });
    add(new THREE.BoxGeometry(w, 0.003, d), cover, 0, h - 0.0015, 0, g);
    add(new THREE.BoxGeometry(w, 0.003, d), cover, 0, 0.0015, 0, g);
    add(new THREE.BoxGeometry(0.003, h, d), cover, -w / 2, h / 2, 0, g);
    add(new THREE.BoxGeometry(w - 0.01, h - 0.006, d - 0.01), pages, 0, h / 2, 0, g);
    place(g, x, y, z, ry);
  };
  book(0.2, 0.028, 0.27, 1.72, vaseTop, 0.83, 0.25, covers[0]);
  book(0.17, 0.022, 0.23, 1.73, vaseTop + 0.028, 0.83, 0.05, covers[2]);
  for (let i = 0, y = 0.68; i < 3; i++) { const h = 0.024 + r() * 0.014; book(0.25, h, 0.18, -0.6, y, R.zBack + 0.27, r() * 0.3, covers[(i * 2 + 1) % 6]); y += h; }

  // ---- Picture above the cabinet
  const art = new THREE.CanvasTexture(paintArt());
  art.colorSpace = THREE.SRGBColorSpace; art.anisotropy = maxAniso;
  add(new RoundedBoxGeometry(0.98, 0.72, 0.03, 3, 0.006), oak, -1.35, 1.58, R.zBack + 0.016);
  add(new THREE.PlaneGeometry(0.93, 0.67), new THREE.MeshStandardMaterial({ map: art, roughness: 0.85 }), -1.35, 1.58, R.zBack + 0.033);

  // ---- Floor lamp
  add(new THREE.CylinderGeometry(0.15, 0.16, 0.025, 48), metal, 3.2, 0.0125, 2.15);
  add(new THREE.CylinderGeometry(0.011, 0.011, 1.42, 16), metal, 3.2, 0.73, 2.15);
  const shade = new THREE.MeshStandardMaterial({ color: 0xfff1da, emissive: 0xffb866, emissiveIntensity: 0.9, roughness: 0.9, side: THREE.DoubleSide });
  add(new THREE.CylinderGeometry(0.15, 0.21, 0.27, 48, 1, true), shade, 3.2, 1.5, 2.15).castShadow = false;
  const lamp = new THREE.PointLight(0xffb469, 2.2, 5, 2);
  lamp.position.set(3.2, 1.48, 2.15);
  scene.add(lamp);

  scene.add(createMirror(oak, R.zBack));

  // ---- Light. The sun does the drama; the rest imitates light bouncing round the room.
  const sun = new THREE.DirectionalLight(0xffc48a, 7.5);
  // low morning sun: reaches across the rug to the table, flowers and sofa
  sun.position.set(-9, 3.55, 1.25);
  sun.target.position.set(0, 1.0, 0.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 1, far: 20 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.015; sun.shadow.radius = 3.5;
  scene.add(sun, sun.target);

  RectAreaLightUniformsLib.init();
  const sky = new THREE.RectAreaLight(0xdfeaff, 3.2, WIN.z1 - WIN.z0, WIN.y1 - WIN.y0);
  sky.position.set(-R.x + 0.02, (WIN.y0 + WIN.y1) / 2, 0);
  sky.lookAt(3, 1, 0);
  scene.add(sky);
  // sunlit floor glowing back up at the room
  scene.add(new THREE.HemisphereLight(0xfff1de, 0xd9a066, 0.75));
  const hall = new THREE.PointLight(0xffe2bd, 4, 5, 2);
  hall.position.set(1.4, 1.5, 4.4);
  hall.castShadow = true;
  scene.add(hall);

  return scene;
}

function tulips(x, y, z) {
  const g = new THREE.Group();
  const r = rng(21);
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x6d8f4a, roughness: 0.6 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x5f8a45, roughness: 0.55, side: THREE.DoubleSide });
  const colors = [0xf07c62, 0xf6b24e, 0xf9e3cf, 0xe85f6c].map((c) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, side: THREE.DoubleSide, emissive: c, emissiveIntensity: 0.05 }));

  // One petal: a cupped surface, wide in the middle and pointed at the tip.
  const petal = new THREE.PlaneGeometry(1, 1, 10, 14);
  const p = petal.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = p.getY(i) + 0.5;
    const width = 0.021 * Math.pow(Math.sin(Math.PI * (0.12 + 0.86 * v)), 0.75);
    const out = 0.024 * Math.sin(Math.PI * (0.06 + 0.72 * v));
    p.setXYZ(i, u * width, v * 0.062, out - u * u * width * 0.45);
  }
  petal.computeVertexNormals();

  for (let i = 0; i < 13; i++) {
    const a = i * 2.4, lean = 0.03 + 0.13 * Math.sqrt(i / 13), len = 0.25 - lean * 0.6 + r() * 0.07;
    const tip = new THREE.Vector3(Math.cos(a) * lean, len, Math.sin(a) * lean);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, -0.08, 0), new THREE.Vector3(tip.x * 0.25, len * 0.6, tip.z * 0.25), tip);
    const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.0032, 8), stemMat);
    const head = new THREE.Group();
    const s = 0.9 + r() * 0.3, open = r() * 0.16;
    for (let k = 0; k < 6; k++) {
      const leaf = new THREE.Mesh(petal, colors[i % 4]);
      const pivot = new THREE.Group();
      leaf.rotation.x = open + (k % 2) * 0.1;
      leaf.scale.setScalar(k % 2 ? 1 : 0.93);
      pivot.add(leaf); pivot.rotation.y = (k * Math.PI) / 3; head.add(pivot);
    }
    head.position.copy(tip); head.scale.setScalar(s);
    head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), curve.getTangent(1));
    g.add(stem, head);
    if (i % 2 === 0) {
      const lg = new THREE.PlaneGeometry(1, 1, 4, 14);
      const q = lg.attributes.position;
      for (let j = 0; j < q.count; j++) {
        const u = q.getX(j) * 2, v = q.getY(j) + 0.5;
        q.setXYZ(j, u * 0.013 * Math.sin(Math.PI * (0.15 + 0.85 * v)), -0.03 + v * 0.2 - v * v * 0.05, 0.015 + v * v * 0.1 + u * u * 0.004);
      }
      lg.computeVertexNormals();
      const leaf = new THREE.Mesh(lg, leafMat);
      leaf.rotation.y = a + 0.9;
      g.add(leaf);
    }
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  g.position.set(x, y, z);
  return g;
}

/** Abstract sunrise over hills. */
function paintArt() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 738;
  const x = c.getContext('2d');
  x.fillStyle = '#f3e7d3'; x.fillRect(0, 0, 1024, 738);
  x.fillStyle = '#e39a5b'; x.beginPath(); x.arc(660, 300, 130, 0, 7); x.fill();
  const r = rng(3);
  ['#d9b48a', '#a9b08c', '#7b8d73', '#3f5a58'].forEach((col, i) => {
    x.fillStyle = col; x.beginPath(); x.moveTo(0, 738);
    const a = r() * 6, b = r() * 6;
    for (let px = 0; px <= 1024; px += 8) x.lineTo(px, 360 + i * 85 + Math.sin(px / 170 + a) * 42 + Math.sin(px / 70 + b) * 9);
    x.lineTo(1024, 738); x.fill();
  });
  for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '60,40,20'},0.05)`; x.fillRect(r() * 1024, r() * 738, 2, 2); }
  return c;
}
