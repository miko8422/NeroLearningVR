import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

/**
 * Wi-Fi Wireless WebXR Config (HTTPS on port 5174)
 * ------------------------------------------------
 * WebXR requires `https://` whenever accessed via a Wi-Fi LAN IP (like
 * `https://192.168.10.50:5174`) instead of `http://localhost:5173`.
 */
export default defineConfig({
  plugins: [basicSsl()],
  server: {
    host: '0.0.0.0',
    port: 5174,
    strictPort: true,
    https: true,
    open: false,
  },
  build: {
    target: 'esnext',
  },
});
