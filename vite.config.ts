import { defineConfig } from 'vite';

// cubejs is a CommonJS package that is only imported from the solver worker; pre-bundle it up front
// so the dev server does not discover it late and reload the page.
export default defineConfig({
  optimizeDeps: { include: ['cubejs'] },
  worker: { format: 'es' },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
        },
      },
    },
  },
});
