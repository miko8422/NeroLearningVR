import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: '0.0.0.0', // Bind IPv4 (127.0.0.1 + LAN 192.168.10.50) so ADB USB tunnel & Wi-Fi both connect!
    port: 5173,
    strictPort: true,
    open: false,
  },
  build: {
    target: 'esnext',
  },
});
