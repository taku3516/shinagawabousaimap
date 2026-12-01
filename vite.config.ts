import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import cesium from 'vite-plugin-cesium';

export default defineConfig(({ mode }) => ({
  base: mode === 'development' ? '/' : '/shinagawabousaimap/',
  plugins: [react(), cesium()],
  server: {
    port: 5173,
    open: false,
  },
}));
