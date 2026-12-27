import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import cesium from 'vite-plugin-cesium';
import { deferCesium } from './scripts/defer-cesium.mjs';

export default defineConfig(({ mode }) => ({
  base:
    mode === 'development' || process.env.WORKERS_CI === '1'
      ? '/'
      : '/shinagawabousaimap/',
  plugins: [react(), cesium(), deferCesium()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('firebase')) return 'vendor-firebase';
          if (id.includes('lucide-react')) return 'vendor-icons';
          if (id.includes('@mapbox/vector-tile') || id.includes('pbf')) {
            return 'vendor-vector';
          }
          if (id.includes('react')) return 'vendor-react';
        },
      },
    },
  },
  server: {
    port: 5173,
    open: false,
  },
}));
