// True flat reflections: draws the room as seen from behind a plane (the floor, the mirror).
import * as THREE from 'three';

const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export function createReflection(planePoint, planeNormal, { mipmaps = false } = {}) {
  const target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: mipmaps,
    minFilter: mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter });
  const cam = new THREE.PerspectiveCamera();
  const n = planeNormal.clone().normalize();
  const flip = (v, isPoint) => v.addScaledVector(n, -2 * (isPoint ? v.clone().sub(planePoint).dot(n) : v.dot(n)));
  const matrix = new THREE.Matrix4();
  const clip = new THREE.Vector4(), q = new THREE.Vector4(), plane = new THREE.Plane();
  return {
    target, matrix,
    render(renderer, scene, camera, w, h) {
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      camera.updateMatrixWorld();
      const eye = camera.getWorldPosition(new THREE.Vector3());
      const dir = camera.getWorldDirection(new THREE.Vector3());
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      cam.position.copy(flip(eye, true));
      cam.up.copy(flip(up, false));
      cam.lookAt(cam.position.clone().add(flip(dir, false)));
      cam.near = camera.near; cam.far = camera.far;
      cam.updateMatrixWorld();
      cam.projectionMatrix.copy(camera.projectionMatrix);
      matrix.multiplyMatrices(BIAS, cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      // Oblique near plane, so nothing behind the surface leaks into its reflection (Lengyel's method)
      plane.setFromNormalAndCoplanarPoint(n, planePoint).applyMatrix4(cam.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const e = cam.projectionMatrix.elements;
      q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      clip.multiplyScalar(2 / clip.dot(q));
      e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - 0.001; e[14] = clip.w;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      const old = renderer.getRenderTarget(), tm = renderer.toneMapping;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, cam);
      renderer.setRenderTarget(old); renderer.toneMapping = tm;
    },
  };
}
