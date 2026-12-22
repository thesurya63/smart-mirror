import { defineConfig } from 'vite';

const a = 'three/addons/';
export default defineConfig({
  base: './',
  resolve: { dedupe: ['three'] },
  // Listed up front so every import shares a single copy of Three.js from the first load.
  optimizeDeps: { include: ['three', 'n8ao', `${a}loaders/GLTFLoader.js`, `${a}loaders/HDRLoader.js`, `${a}utils/BufferGeometryUtils.js`,
    ...['EffectComposer', 'UnrealBloomPass', 'OutputPass'].map((n) => `${a}postprocessing/${n}.js`)] },
  build: { target: 'esnext', chunkSizeWarningLimit: 1500 },
});
