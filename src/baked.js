// Bounced light. Blender works out how light really spreads round the still room (tools/bake.py) and
// stores one colour per vertex. The sun itself stays live, so moving things can still cast shadows.
import * as THREE from 'three';

const mirrorUniforms = () => ({ uRefl: { value: null }, uReflMatrix: { value: new THREE.Matrix4() }, uReflOn: { value: 0 } });

/** Every mesh that receives baked light, in a fixed order shared with the baker. */
export function bakeTargets(scene) {
  const list = [];
  scene.traverse((o) => { if (o.isMesh && o.userData.bake !== false) list.push(o); });
  return list;
}

export function patchMaterial(mat, { reflective = false } = {}) {
  if (mat.userData.patched) return mat;
  mat.userData.patched = true;
  if (reflective) mat.userData.reflection = mirrorUniforms();
  mat.onBeforeCompile = (sh) => {
    if (reflective) Object.assign(sh.uniforms, mat.userData.reflection);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 baked; centroid varying vec3 vBaked; // centroid: never read outside the surface
        ${reflective ? 'uniform mat4 uReflMatrix; varying vec4 vReflPos;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vBaked = baked;
        ${reflective ? 'vReflPos = uReflMatrix * modelMatrix * vec4(position, 1.0);' : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        centroid varying vec3 vBaked;
        ${reflective ? 'uniform sampler2D uRefl; uniform float uReflOn; varying vec4 vReflPos;' : ''}`)
      .replace('#include <lights_fragment_maps>', `
        // Bounced light, tilted slightly towards the window so fabric and grain keep their relief in the shade.
        vec3 toWindow = normalize((viewMatrix * vec4(-1.0, 0.25, 0.0, 0.0)).xyz);
        float relief = clamp(1.0 + 0.9 * dot(normal - nonPerturbedNormal, toWindow), 0.35, 1.7);
        irradiance += clamp(vBaked, 0.0, 18.0) * PI * relief;
        #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
          vec3 gloss = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
          // Dark corners should not shine
          gloss *= smoothstep(0.0, 0.35, dot(vBaked, vec3(0.333)));
          ${reflective ? `
          vec2 ruv = vReflPos.xy / vReflPos.w + (normal - nonPerturbedNormal).xy * 0.05;
          vec3 seen = textureLod(uRefl, ruv, material.roughness * 11.0).rgb;
          gloss = mix(gloss, seen, uReflOn);` : ''}
          radiance += gloss;
        #endif`);
  };
  mat.customProgramCacheKey = () => `baked-${reflective}`;
  return mat;
}

const TINT = [0.95, 1, 1.12];       // a touch less orange than the raw result
const FILL = [1.1, 1, 0.85];        // colour of the room's average light
const fromHalf = THREE.DataUtils.fromHalfFloat;

/** Loads the baked colours. Returns false, leaving a plain fill, if they are missing or out of date. */
export async function applyBake(scene) {
  const targets = bakeTargets(scene);
  const total = targets.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
  let data = null;
  try {
    const r = await fetch('bake/light.bin');
    if (r.ok) data = new Uint16Array(await r.arrayBuffer());
  } catch { /* handled below */ }
  const fresh = data?.length === total * 3;
  let at = 0;
  const used = new Set();
  for (const m of targets) {
    if (used.has(m.geometry)) m.geometry = m.geometry.clone(); // same shape, different place, different light
    used.add(m.geometry);
    const n = m.geometry.attributes.position.count * 3;
    const out = new Float32Array(n);
    if (fresh) {
      for (let i = 0; i < n; i++) out[i] = fromHalf(data[at + i]) * TINT[i % 3];
      // Points buried in, or on the back of, thin overlapping parts (leaves, slats) record no light at all.
      let dark = 0;
      for (let i = 0; i < n; i += 3) if (out[i] + out[i + 1] + out[i + 2] < 0.09) dark++;
      const floor = dark > n / 3 * 0.08 ? 0.17 : 0.03;
      for (let i = 0; i < n; i++) out[i] = Math.max(out[i], floor * FILL[i % 3]);
    }
    else out.fill(0.5);
    at += n;
    m.geometry.setAttribute('baked', new THREE.BufferAttribute(out, 3));
  }
  return fresh;
}

/** Everything the baker needs, as plain arrays. Used by tools/bake.mjs. */
export function exportForBake(scene) {
  scene.updateMatrixWorld(true);
  const colour = averageColour();
  const meshes = [], chunks = [];
  let bytes = 0;
  const push = (arr) => { const o = bytes; chunks.push(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength)); bytes += arr.byteLength; return o; };
  const targets = new Set(bakeTargets(scene));
  const all = [...targets];
  scene.traverse((o) => { if (o.isMesh && !targets.has(o) && o.userData.blocksLight) all.push(o); });
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const m of all) {
    const p = m.geometry.attributes.position, nn = m.geometry.attributes.normal, ix = m.geometry.index;
    const pos = new Float32Array(p.count * 3), nor = new Float32Array(p.count * 3);
    nm.getNormalMatrix(m.matrixWorld);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray(pos, i * 3);
      v.fromBufferAttribute(nn, i).applyMatrix3(nm).normalize().toArray(nor, i * 3);
    }
    const idx = ix ? Uint32Array.from(ix.array) : Uint32Array.from({ length: p.count }, (_, i) => i);
    const e = m.material.emissive ?? new THREE.Color(0);
    meshes.push({
      target: targets.has(m), shell: !!m.userData.shell, verts: p.count, tris: idx.length / 3,
      pos: push(pos), nor: push(nor), idx: push(idx),
      color: m.material.metalness > 0.6 ? [0.25, 0.25, 0.25] : colour(m.material),
      emit: [e.r, e.g, e.b].map((c) => c * (m.material.emissiveIntensity ?? 0)),
    });
  }
  const bin = new Uint8Array(bytes);
  let o = 0;
  for (const c of chunks) { bin.set(c, o); o += c.byteLength; }
  return { meshes, bin };
}

function averageColour() {
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const x = c.getContext('2d', { willReadFrequently: true });
  const seen = new Map();
  return (mat) => {
    const col = mat.color.clone();
    if (mat.map) {
      if (!seen.has(mat.map)) {
        x.clearRect(0, 0, 1, 1); x.drawImage(mat.map.image, 0, 0, 1, 1);
        const [r, g, b, a] = x.getImageData(0, 0, 1, 1).data;
        seen.set(mat.map, new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace).multiplyScalar(a ? 1 : 0));
      }
      col.multiply(seen.get(mat.map));
    }
    return [col.r, col.g, col.b];
  };
}
