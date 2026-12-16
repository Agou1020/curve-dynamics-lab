import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/\/three\//.test(id)) return 'three';
          if (/\/(recharts|victory-vendor|d3-[^/]+)\//.test(id)) return 'charts';
          if (/\/katex\//.test(id)) return 'math';
          if (/\/lucide-react\//.test(id)) return 'icons';
          if (/\/(react|react-dom|scheduler)\//.test(id)) return 'react-vendor';
          return undefined;
        },
      },
    },
  },
});
