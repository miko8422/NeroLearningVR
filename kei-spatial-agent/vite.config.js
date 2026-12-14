import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 5175,
    strictPort: true,
    open: false,
    watch: {
      ignored: ['**/public/models/**'],
    },
  },
  build: {
    target: 'esnext',
  },
});
