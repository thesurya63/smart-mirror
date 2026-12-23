// Pictures for the "build your own" page: node tools/parts-picture.mjs <folder> [scale]
// The mirror taken apart, one see-through layer for each part, a close view of each part, and where its details sit.
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = createRequire(import.meta.url)('playwright');
const folder = process.argv[2], S = +(process.argv[3] ?? 2); await mkdir(folder, { recursive: true });
const server = await createServer({ server: { port: 0, hmr: false }, logLevel: 'error' }); await server.listen();
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }), page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', (e) => console.log('ERROR', e.stack.slice(0, 600)));
await page.goto(`http://localhost:${server.httpServer.address().port}/?capture`); await page.waitForFunction(() => window.film?.ready, null, { timeout: 60000 });
const plan = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('./parts-picture.json', import.meta.url)));
await page.evaluate(([S, T]) => {
  film.seek(T); // which page the screen shows
  const { scene, kit } = film.inside, { THREE, rounded, front, device, pieces, pi, speaker, camera: eyes, floor } = kit, V = THREE.Vector3, r = film.renderer;
  scene.background = null; scene.fog = null; floor.visible = false; r.setClearColor(0x000000, 1); r.setPixelRatio(1);
  device.glass.material = new THREE.MeshBasicMaterial({ map: device.glass.material.uniforms.picture.value, toneMapped: false });
  for (const o of [...kit.cables, ...kit.pulses, ...kit.cards, ...kit.waves, kit.orb, kit.hdmiPlug]) o.visible = false;
  // Each part becomes one group that turns and grows round its own middle
  scene.updateMatrixWorld(true);
  const parts = {}, make = (id, objects) => {
    const g = new THREE.Group(); front.updateMatrixWorld(true); const box = new THREE.Box3(); objects.forEach((o) => box.expandByObject(o)); const c = front.worldToLocal(box.getCenter(new V()));
    g.position.copy(c); front.add(g); objects.forEach((o) => { g.add(o); o.position.sub(c); }); parts[id] ??= []; parts[id].push(g); g.userData.home = c; return g;
  };
  const meshes = (n) => pieces[n].filter(({ o }) => o !== pieces.speaker[0].o).map(({ o }) => o);
  const g = { box: make('box', meshes('box')), lip: make('box', meshes('lip')), bars: make('box', meshes('bars')), monitor: make('monitor', meshes('monitor')), webcam: make('webcam', meshes('webcam')), pi: make('pi', [pi.group]), speaker: make('speaker', [speaker]) };
  parts.stand = [...new Set(meshes('stand').map((o) => (o.parent === front || o.parent === device.group ? o : o.parent)))];
  const rubber = new THREE.MeshStandardMaterial({ color: 0x3d424c, roughness: 0.45 }), wires = new THREE.Group(); front.add(wires); parts.cables = [wires];
  const block = (w, h, d, col, y = 0, x = 0, metal = 0) => { const m = new THREE.Mesh(rounded(w, h, d, Math.min(w, h, d) * 0.2, { step: 0.01 }), new THREE.MeshStandardMaterial({ color: col, roughness: 0.4, metalness: metal })); m.position.set(x, y, 0); m.castShadow = true; return m; };
  g.plug = new THREE.Group(); g.plug.add(block(0.042, 0.062, 0.03, 0xe9e6e0), block(0.006, 0.018, 0.002, 0xc9ccd0, 0.039, -0.0065, 0.9), block(0.006, 0.018, 0.002, 0xc9ccd0, 0.039, 0.0065, 0.9)); g.plug.userData.home = new V(0, 1.42, 0); front.add(g.plug); parts.cables.push(g.plug);
  Object.assign(g, { board: pi.group, cone: speaker }); // the same parts, in their own directions
  // Layers of the big picture. The box is three layers but one part.
  const layers = { stand: parts.stand, bars: [g.bars], box: [g.box], cables: [wires, g.plug], monitor: [g.monitor], speaker: [g.speaker], pi: [g.pi], webcam: [g.webcam], lip: [g.lip] };
  const cam = new THREE.PerspectiveCamera(20, 1, 0.1, 40), white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const all = Object.keys(parts), show = (ids) => all.forEach((id) => parts[id].forEach((o) => { o.visible = ids.includes(id); }));
  const only = (ids) => { show([]); ids.forEach((id) => layers[id].forEach((o) => { o.visible = true; })); };
  window.kitchen = {
    layers: Object.keys(layers),
    layer(ids, mask) { return this.shoot(null, mask, () => only(ids)); },
    ids() { // every part in its own flat colour, to know what a finger touches
      const back = []; Object.values(layers).forEach((list, i) => list.forEach((o) => o.traverse((m) => { if (m.isMesh) { back.push([m, m.material]); m.material = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB((i + 1) * 20 / 255, 0, 0, THREE.SRGBColorSpace), toneMapped: false }); } })));
      const png = this.shoot(null, false, () => only(Object.keys(layers))); back.forEach(([m, a]) => { m.material = a; }); return png; },
    centres() { return Object.fromEntries(['bars', 'box', 'monitor', 'speaker', 'pi', 'webcam', 'lip'].map((n) => [n, this.where(n, 0, 0, 0)])); },
    all, place(at) { for (const [n, [x, y, z, k = 1, turn = 0, tip = 0]] of Object.entries(at)) { const o = g[n]; o.position.copy(o.userData.home).add(new V(x, y, z)); o.scale.setScalar(k); o.rotation.set(tip, turn, 0); } front.updateMatrixWorld(true); },
    wire(list) { wires.clear(); for (const [a, b, sag, rad, bend = 0.12] of list) {
      const at = ([n, x, y, z]) => (n ? front.worldToLocal(g[n].localToWorld(new V(x, y, z))) : new V(x, y, z)), p = at(a), q = at(b), pd = at([a[0], a[1] + a[4], a[2] + a[5], a[3] + a[6]]), qd = at([b[0], b[1] + b[4], b[2] + b[5], b[3] + b[6]]);
      const mid = pd.clone().lerp(qd, 0.5).add(new V(...sag));
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p, pd, mid, qd, q], false, 'centripetal'), 90, rad, 10), rubber); m.castShadow = true; wires.add(m);
      for (const [u, v] of [[p, pd], [q, qd]]) { const d = v.clone().sub(u).normalize(), k = new THREE.Mesh(new THREE.CylinderGeometry(rad * 2.4, rad * 2.4, rad * 9, 20), rubber); k.position.copy(u).addScaledVector(d, rad * 4.5); k.quaternion.setFromUnitVectors(new V(0, 1, 0), d); wires.add(k); }
    } },
    aim({ az, el, look, dist, fov, w, h }) { const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el), l = new V(...look); cam.fov = fov; cam.aspect = w / h; cam.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(dist).add(l); cam.lookAt(l); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); r.setSize(w * S, h * S, false); },
    frame(id, view) { // fit the camera to one part
      show([id]); const b = new THREE.Box3(); parts[id].forEach((o) => b.expandByObject(o)); const s = b.getBoundingSphere(new THREE.Sphere()); this.aim({ ...view, look: s.center.toArray(), dist: s.radius * (view.near ?? 1) / Math.sin(THREE.MathUtils.degToRad(view.fov / 2)) }); },
    shoot(ids, mask, choose) { if (choose) choose(); else show(ids); scene.overrideMaterial = mask ? white : null; const tone = r.toneMapping; if (mask) r.toneMapping = THREE.NoToneMapping; r.shadowMap.needsUpdate = true; r.setRenderTarget(null); r.render(scene, cam); r.toneMapping = tone; scene.overrideMaterial = null; return r.domElement.toDataURL('image/png').slice(22); },
    where(n, x, y, z) { const o = g[n], p = (o ? o.localToWorld(new V(x, y, z)) : front.localToWorld(new V(x, y, z))).project(cam); return [+((p.x + 1) * 50).toFixed(2), +((1 - p.y) * 50).toFixed(2)]; },
  };
}, [S, plan.time]);
const save = async (name, ids, mask) => writeFile(`${folder}/${name}.png`, Buffer.from(await page.evaluate(([i, m]) => kitchen.shoot(i, m), [ids, mask]), 'base64'));
const all = await page.evaluate(() => kitchen.all), spots = {}, put = (name, png) => writeFile(`${folder}/${name}.png`, Buffer.from(png, 'base64'));
const together = Object.fromEntries(Object.keys(plan.apart).map((k) => [k, [0, 0, 0]]));
await page.evaluate(([p, home]) => { kitchen.place(home); kitchen.aim(p.view); }, [plan, together]);
const meta = { home: await page.evaluate(() => kitchen.centres()) }, whole = all.filter((x) => x !== 'cables');
await save('whole', whole); await save('whole-mask', whole, true);
await page.evaluate((p) => { kitchen.place(p.apart); kitchen.wire(p.wires); }, plan);
meta.apart = await page.evaluate(() => kitchen.centres()); meta.layers = await page.evaluate(() => kitchen.layers); await put('ids', await page.evaluate(() => kitchen.ids()));
for (const id of meta.layers) for (const mask of [false, true]) await put(`${id}${mask ? '-mask' : ''}`, await page.evaluate(([i, m]) => kitchen.layer([i], m), [id, mask]));
for (const [id, c] of Object.entries(plan.close)) {
  await page.evaluate(([id, c]) => { kitchen.place(c.place ?? { box: [0, 0, 0], lip: [0, 0, 0], bars: [0, 0, 0], monitor: [0, 0, 0], webcam: [0, 0, 0], pi: [0, 0, 0], speaker: [0, 0, 0] }); if (c.wires) kitchen.wire(c.wires); kitchen.frame(id, c.view); }, [id, c]);
  await save(`close-${id}`, [id]); await save(`close-${id}-mask`, [id], true);
  spots[id] = await page.evaluate((s) => s.map(([text, ...at]) => [text, ...kitchen.where(...at)]), c.spots);
}
await writeFile(`${folder}/spots.json`, JSON.stringify({ ...meta, spots })); await browser.close(); await server.close(); process.exit(0);
