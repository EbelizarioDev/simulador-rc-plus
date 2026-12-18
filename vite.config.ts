/**
 * Vite: the dev server and the production bundle for the 3D viewer.
 *
 * `npm run dev` serves `index.html` from the repository root and transforms the
 * TypeScript as it is asked for it, so the viewer runs with no build step of its
 * own. `npm run build` writes `dist/`, which `.gitignore` already excludes. The
 * legacy airframe's versioned images remain in `src/assets/airframe/`. Let
 * Rollup remove their unused imports when building the procedural flight models.
 * No external assets are needed for the field.
 *
 * GitHub Pages serves the repository's site under `/simulador-rc-plus/`, so the
 * production bundle is built with that base path; the dev server keeps `/` so
 * `npm run dev` still opens at http://localhost:5193/ (M10 T1).
 *
 * Nothing here changes how the tests run: `vitest.config.ts` is a separate file
 * and `npm test` never loads this one.
 */

import { defineConfig } from 'vite';

/** The path GitHub Pages serves this repository's site under. */
export const PAGES_BASE = '/simulador-rc-plus/';

export default defineConfig(({ command, isPreview, mode }) => ({
  base: command === 'build' || isPreview ? PAGES_BASE : '/',
  // The core's own modules import each other without file extensions (Node strips
  // the types and the demo's hook resolves them), so the bundle has to resolve
  // them the same way rather than insisting on `./frames.ts`.
  resolve: {
    extensions: ['.ts', '.mts', '.js', '.mjs', '.json'],
  },
  build: {
    // Top-level await and class fields are in the core already; ES2022 is what
    // every browser the owner might fly this on keeps.
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: path => path.includes('/src/assets/airframe/') ? true : undefined,
    // The browser can keep Three.js cached between Pages deployments. The
    // downloadable HTML still runs from file:// with one inline module.
    rollupOptions: mode === 'portable' ? {} : {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/')) return 'three';
        },
      },
    },
    // A viewer is not a library: keep the warning threshold honest but quiet.
    chunkSizeWarningLimit: 1024,
  },
  server: {
    port: 5193,
    strictPort: false,
  },
}));
